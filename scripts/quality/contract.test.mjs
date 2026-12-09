import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createBaseline } from "@servrox/code-quality/baseline";

import { assertBaselineDoesNotGrow } from "./baseline.mjs";
import { assertConsumerContract, readConsumerContract } from "./contract.mjs";

const actual = readConsumerContract();

const firstPartyRoots = [
  ".github",
  "docs/listing/openai/review-video",
  "scripts",
  "packages",
  "site",
  "skills",
  "incubator",
  "skill-evals",
];

const runFixture = (sources) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-quality-"));

  try {
    for (const root of firstPartyRoots) {
      mkdirSync(path.join(directory, root), { recursive: true });
    }

    for (const [name, source] of Object.entries(sources)) {
      mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
      writeFileSync(path.join(directory, name), source);
    }

    for (const name of ["oxlint", "oxfmt"]) {
      const target = new URL(`../../${name}.config.mjs`, import.meta.url).href;
      writeFileSync(
        path.join(directory, `${name}.config.mjs`),
        `import config from ${JSON.stringify(target)};\n\nexport default { ...config };\n`,
      );
    }

    const report = new URL("report.mjs", import.meta.url).href;

    return spawnSync(
      "node",
      [
        "--input-type=module",
        "--eval",
        `import { collectFindings } from ${JSON.stringify(report)}; console.log(JSON.stringify(collectFindings()));`,
      ],
      {
        cwd: directory,
        encoding: "utf-8",
        timeout: 30_000,
        maxBuffer: 4 * 1024 * 1024,
      },
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const commitHistoryFixture = (directory, baseline) => {
  const git = (args, input) =>
    execFileSync("git", args, { cwd: directory, input, encoding: "utf-8" }).trim();

  git(["init", "--quiet"]);

  const manifest = git(["hash-object", "-w", "--stdin"], JSON.stringify(actual.manifest));
  let entries = `100644 blob ${manifest}\tpackage.json\n`;

  if (baseline !== null) {
    const allowance =
      baseline === "missing-blob"
        ? "f".repeat(40)
        : git(["hash-object", "-w", "--stdin"], JSON.stringify(baseline, null, 2));

    const quality = git(["mktree", "--missing"], `100644 blob ${allowance}\tlint-baseline.json\n`);
    const tools = git(["mktree"], `040000 tree ${quality}\tquality\n`);
    entries += `040000 tree ${tools}\ttools\n`;
  }

  const tree = git(["mktree"], entries);

  return git(
    [
      "-c",
      "user.name=Quality fixture",
      "-c",
      "user.email=quality@example.invalid",
      "commit-tree",
      tree,
    ],
    "Shared quality history fixture\n",
  );
};

const runHistoryFixture = (previous, candidate) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-quality-history-"));

  try {
    const revision = commitHistoryFixture(directory, previous);
    const history = new URL("baseline.mjs", import.meta.url).href;
    writeFileSync(path.join(directory, "candidate.json"), JSON.stringify(candidate));

    return spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { readFileSync } from "node:fs"; import { checkBaselineHistory } from ${JSON.stringify(history)}; checkBaselineHistory(JSON.parse(readFileSync("candidate.json", "utf-8")));`,
      ],
      {
        cwd: directory,
        env: { ...process.env, QUALITY_BASE_SHA: revision },
        encoding: "utf-8",
        timeout: 30_000,
      },
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

test("the real consumer imports the required shared policy and keeps its CI gate", () => {
  assertConsumerContract(actual);
});

test("mutable pins, missing presets, local weakening and skipped roots fail the consumer contract", () => {
  const manifest = structuredClone(actual.manifest);
  manifest.devDependencies["@servrox/code-quality"] = "github:servrox/code-quality#main";
  assert.throws(() => assertConsumerContract({ ...actual, manifest }));
  assert.throws(() =>
    assertConsumerContract({
      ...actual,
      lint: { ...actual.lint, extends: actual.lint.extends.slice(1) },
    }),
  );
  assert.throws(() =>
    assertConsumerContract({ ...actual, lint: { ...actual.lint, rules: { "max-lines": "off" } } }),
  );
  assert.throws(() =>
    assertConsumerContract({ ...actual, lint: { ...actual.lint, overrides: [] } }),
  );
  assert.throws(() => assertConsumerContract({ ...actual, roots: ["scripts"] }));
});

test("the aggregate, PR-base budget comparison and non-optional hosted gate cannot be removed", () => {
  const manifest = structuredClone(actual.manifest);
  manifest.scripts.validate = 'bun exec "pnpm run validate:skills"';
  assert.throws(() => assertConsumerContract({ ...actual, manifest }));

  const workflow = structuredClone(actual.workflow);
  const gate = workflow.jobs.validate.steps.find(({ run }) => run === "pnpm run validate");
  delete gate.env.QUALITY_BASE_SHA;
  assert.throws(() => assertConsumerContract({ ...actual, workflow }));

  gate.env.QUALITY_BASE_SHA = `\${{ github.event.pull_request.base.sha }}`;
  gate["continue-on-error"] = true;
  assert.throws(() => assertConsumerContract({ ...actual, workflow }));
});

test("large committed baselines accept retained or reduced allowances and reject growth", () => {
  const previous = createBaseline(
    Array.from({ length: 12_000 }, (_, index) => ({
      file: `scripts/legacy-${index}.mjs`,
      rule: "eslint(max-lines)",
      message: "File has too many lines (<value>). Maximum allowed is 300.",
      value: 301,
    })),
  );

  assert.ok(Buffer.byteLength(JSON.stringify(previous, null, 2)) > 1024 * 1024);

  for (const candidate of [previous, createBaseline([])]) {
    const result = runHistoryFixture(previous, candidate);
    assert.equal(result.status, 0, result.stderr);
  }

  const increased = structuredClone(previous);
  increased.entries[Object.keys(increased.entries)[0]][0] += 1;
  const result = runHistoryFixture(previous, increased);
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /Migration allowances must not grow/u);
});

test("a base without a baseline cannot acquire new allowances", () => {
  const empty = createBaseline([]);

  const finding = {
    file: "scripts/new.mjs",
    rule: "eslint(no-debugger)",
    message: "Unexpected debugger statement.",
    value: 1,
  };

  const clean = runHistoryFixture(null, empty);
  const increased = runHistoryFixture(null, createBaseline([finding]));

  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(increased.status, 1, increased.stdout);
  assert.match(increased.stderr, /Migration allowances must not grow/u);
});

test("an unreadable baseline in the base fails closed", () => {
  const result = runHistoryFixture("missing-blob", createBaseline([]));
  assert.notEqual(result.status, 0, result.stdout);
  assert.match(result.stderr, /Could not read the PR base baseline/u);
});

test("the actual shared sweep finds excess functions in every maintained source root", () => {
  const source = Array.from(
    { length: 9 },
    (_, index) => `function candidate${index}() { return ${index}; }`,
  ).join("\n");

  const result = runFixture(
    Object.fromEntries(firstPartyRoots.map((root) => [`${root}/candidate.mjs`, source])),
  );

  assert.equal(result.status, 0, result.stderr);

  const findings = JSON.parse(result.stdout);

  for (const root of firstPartyRoots) {
    assert.ok(
      findings.some(
        (finding) =>
          finding.file === `${root}/candidate.mjs` &&
          finding.message === "Maximum 8 top-level functions per file.",
      ),
      root,
    );
  }

  const baseline = createBaseline(findings);
  assertBaselineDoesNotGrow(baseline, baseline);
  assertBaselineDoesNotGrow(createBaseline([]), baseline);
  assert.throws(() => assertBaselineDoesNotGrow(baseline, createBaseline([])));
});

test("review-video React policy is scoped and preserves the shared function budget", () => {
  const source = Array.from(
    { length: 9 },
    (_, index) => `export const Candidate${index} = () => <button>Example</button>;`,
  ).join("\n");

  const scoped = "docs/listing/openai/review-video/src/candidate.tsx";
  const outside = "site/src/candidate.tsx";
  const result = runFixture({ [scoped]: source, [outside]: source });
  assert.equal(result.status, 0, result.stderr);

  const findings = JSON.parse(result.stdout);
  assert.ok(
    findings.some(
      (finding) => finding.file === scoped && finding.rule === "react(button-has-type)",
    ),
  );
  assert.ok(
    findings.some(
      (finding) =>
        finding.file === scoped && finding.message === "Maximum 8 top-level functions per file.",
    ),
  );
  assert.ok(
    !findings.some(
      (finding) => finding.file === outside && finding.rule === "react(button-has-type)",
    ),
  );
});

test("a real parser failure cannot become an empty passing report", () => {
  const result = runFixture({ "scripts/broken.mjs": "export const = ;" });
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /scripts\/broken\.mjs:1:\d+:/u);
  assert.match(result.stderr, /Expected|Unexpected/u);
});

test("facade exceptions preserve explicit export and physical file budgets", () => {
  const source = Array.from(
    { length: 6 },
    (_, index) => `export const candidate${index} = ${index};`,
  ).join("\n");

  const result = runFixture({
    "scripts/lib/animated-image.mjs": `${source}\n${"// fixture\n".repeat(301)}`,
  });

  assert.equal(result.status, 0, result.stderr);

  const findings = JSON.parse(result.stdout);
  assert.ok(
    findings.some((finding) => finding.message === "Maximum 5 explicit ESM exports per file."),
  );
  assert.ok(findings.some((finding) => finding.rule === "eslint(max-lines)"));
});
