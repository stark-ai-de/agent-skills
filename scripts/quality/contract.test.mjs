import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createBaseline } from "@servrox/code-quality/baseline";

import { assertConsumerContract, readConsumerContract } from "./contract.mjs";
import { qualityBuildPrerequisites } from "./build-prerequisites.mjs";

const actual = readConsumerContract();

const commitHistoryFixture = (directory, baseline) => {
  const git = (args, input) =>
    execFileSync("git", args, { cwd: directory, input, encoding: "utf-8" }).trim();

  git(["init", "--quiet"]);

  const manifest = git(["hash-object", "-w", "--stdin"], JSON.stringify(actual.manifest));
  const allowance = git(["hash-object", "-w", "--stdin"], JSON.stringify(baseline, null, 2));
  const quality = git(["mktree"], `100644 blob ${allowance}\tlint-baseline.json\n`);
  const tools = git(["mktree"], `040000 tree ${quality}\tquality\n`);

  const tree = git(
    ["mktree"],
    `100644 blob ${manifest}\tpackage.json\n040000 tree ${tools}\ttools\n`,
  );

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

test("stale dependency selectors, missing presets, local weakening and skipped roots fail the consumer contract", () => {
  const manifest = structuredClone(actual.manifest);

  for (const pin of [
    "0.2.0",
    "*",
    "^0.2.0",
    "~0.2.0",
    "0.2.0-rc.1",
    "github:servrox/code-quality#main",
  ]) {
    manifest.devDependencies["@servrox/code-quality"] = pin;
    assert.throws(() => assertConsumerContract({ ...actual, manifest }));
  }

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
  assert.throws(() =>
    assertConsumerContract({ ...actual, quality: { ...actual.quality, roots: ["scripts"] } }),
  );
});

test("npm pins reject installed-version drift, lock mismatches and missing integrity", () => {
  for (const field of ["specifier", "version"]) {
    const lock = structuredClone(actual.lock);
    lock.importers["."].devDependencies["@servrox/code-quality"][field] = "99.0.0";
    assert.throws(() => assertConsumerContract({ ...actual, lock }));
  }

  const installed = actual.lock.importers["."].devDependencies["@servrox/code-quality"].version;
  const key = `@servrox/code-quality@${installed.split("(")[0]}`;

  for (const resolution of [
    {},
    { integrity: "sha512-invalid" },
    {
      integrity: actual.lock.packages[key].resolution.integrity,
      tarball: "https://example.invalid/package.tgz",
    },
  ]) {
    const lock = structuredClone(actual.lock);
    lock.packages[key].resolution = resolution;
    assert.throws(() => assertConsumerContract({ ...actual, lock }));
  }
});

test("the aggregate, PR-base budget comparison and non-optional hosted gate cannot be removed", () => {
  const manifest = structuredClone(actual.manifest);
  manifest.scripts.validate = 'bun exec "pnpm run validate:skills"';
  assert.throws(() => assertConsumerContract({ ...actual, manifest }));

  const workflow = structuredClone(actual.workflow);

  const gate = workflow.jobs.contracts.steps.find(
    ({ run }) => run === 'bun --bun scripts/repo/validate-contracts.mjs "$VALIDATION_GROUP"',
  );

  delete gate.env.QUALITY_BASE_SHA;
  assert.throws(() => assertConsumerContract({ ...actual, workflow }));

  gate.env.QUALITY_BASE_SHA = `\${{ github.event.pull_request.base.sha }}`;
  gate["continue-on-error"] = true;
  assert.throws(() => assertConsumerContract({ ...actual, workflow }));

  delete gate["continue-on-error"];
  workflow.jobs.validate.needs = ["contracts"];
  assert.throws(() => assertConsumerContract({ ...actual, workflow }));
});

test("typed quality entrypoints retain their enabled workspace build prerequisites", () => {
  for (const hook of qualityBuildPrerequisites.keys()) {
    const manifest = structuredClone(actual.manifest);
    Reflect.deleteProperty(manifest.scripts, hook);
    assert.throws(() => assertConsumerContract({ ...actual, manifest }));
  }

  assert.throws(() =>
    assertConsumerContract({
      ...actual,
      workspace: { ...actual.workspace, enablePrePostScripts: false },
    }),
  );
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
