import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

import "./catalog-tables.test.mjs";
import "./simplification-contract.test.mjs";
import "./portless-guide.test.mjs";
import { PUBLIC_ARCHITECTURE_ADR_IDS } from "../../lib/architecture-compass-inventory.mjs";

const run = function run(validator = "architecture-compass") {
  const result = spawnSync(
    process.execPath,
    [path.join(source, "scripts/validation", validator, "validate.mjs")],
    { cwd: root, encoding: "utf-8", timeout: 30_000 },
  );

  assert.ifError(result.error);

  return result;
};

const rejects = function rejects(label, relative, change, pattern) {
  const target = path.join(root, relative);
  const original = fs.readFileSync(target, "utf-8");

  try {
    const candidate = change(original);

    if (candidate === null) {
      fs.unlinkSync(target);
    } else {
      assert.notEqual(candidate, original, label);
      fs.writeFileSync(target, candidate);
    }

    const result = run();
    assert.notEqual(result.status, 0, label);
    assert.match(result.stderr, pattern, label);
  } finally {
    fs.writeFileSync(target, original);
  }
};

const unapprovedId = String(Math.max(...PUBLIC_ARCHITECTURE_ADR_IDS) + 1).padStart(3, "0");

const source = process.cwd();
const root = fs.mkdtempSync(path.join(os.tmpdir(), "architecture-contract-"));
const skill = "skills/engineering-workflows/architecture-compass";
const refs = `${skill}/references`;

const stems = new Map(
  [54, 59, 60, 61, 62, 65, 66].map((id) => [
    id,
    fs
      .readdirSync(path.join(source, refs))
      .find(
        (name) =>
          name.startsWith(`ac-adr-${id.toString().padStart(3, "0")}-`) && name.endsWith(".long.md"),
      )
      .slice(0, -8),
  ]),
);

const file = (id, variant) => `${refs}/${stems.get(id)}.${variant}.md`;

try {
  for (const directory of [
    skill,
    "skills/engineering-workflows/code-quality",
    "docs/adrs",
    "docs/adrs.md",
    "scripts/validation/adrs",
    "scripts/validation/architecture-compass",
    "skill-evals/architecture-compass",
  ]) {
    fs.cpSync(path.join(source, directory), path.join(root, directory), {
      recursive: true,
      filter: (p) =>
        !p.split(path.sep).some((part) => ["node_modules", ".cache", "reports"].includes(part)),
    });
  }

  const baseline = run();
  assert.equal(baseline.status, 0, baseline.stderr);
  const repositoryBaseline = run("adrs");
  assert.equal(repositoryBaseline.status, 0, repositoryBaseline.stderr);
  rejects(
    "amended provider Short remains locked",
    file(54, "short"),
    (s) => s.replace("Silence is not refusal.", "Silence is refusal."),
    /AC-ADR-054: Short Decision summary drifted from its accepted lock/u,
  );
  rejects(
    "amended provider Long remains locked",
    file(54, "long"),
    (s) => s.replace("Silence is not refusal.", "Silence is refusal."),
    /AC-ADR-054: Long Decision drifted from its accepted lock/u,
  );

  const repositoryWorktreeFiles = ["short", "long"].map((variant) =>
    path.join(root, `docs/adrs/0029-keep-linked-worktrees-inside-the-repository.${variant}.md`),
  );

  const repositoryOriginals = repositoryWorktreeFiles.map((target) =>
    fs.readFileSync(target, "utf-8"),
  );

  try {
    // Keep Short/Long equal so only the accepted-decision lock can catch this drift.
    for (const [index, target] of repositoryWorktreeFiles.entries()) {
      const candidate = repositoryOriginals[index].replace(
        "Each worktree has at most one active writer.",
        "Each worktree may have multiple active writers.",
      );

      assert.notEqual(candidate, repositoryOriginals[index]);
      fs.writeFileSync(target, candidate);
    }

    const result = run("adrs");
    assert.notEqual(result.status, 0, "amended repository decision remains locked");
    assert.match(result.stderr, /ADR-0029 Decision drifted from its accepted lock/u);
  } finally {
    for (const [index, target] of repositoryWorktreeFiles.entries()) {
      fs.writeFileSync(target, repositoryOriginals[index]);
    }
  }

  rejects("missing variant", file(59, "short"), () => null, /missing|triplet/iu);
  rejects("missing sparse-ID variant", file(66, "guide"), () => null, /missing|triplet/iu);

  const unexpectedFiles = ["short", "long", "guide"].map((variant) =>
    file(66, variant).replace("ac-adr-066-", `ac-adr-${unapprovedId}-`),
  );

  try {
    for (const [index, variant] of ["short", "long", "guide"].entries()) {
      fs.writeFileSync(
        path.join(root, unexpectedFiles[index]),
        fs
          .readFileSync(path.join(root, file(66, variant)), "utf-8")
          .replaceAll("AC-ADR-066", `AC-ADR-${unapprovedId}`)
          .replaceAll("ac-adr-066-", `ac-adr-${unapprovedId}-`),
      );
    }

    const result = run();
    assert.notEqual(result.status, 0, "unexpected complete triplet beyond the approved inventory");
    assert.match(
      result.stderr,
      new RegExp(`AC-ADR-${unapprovedId}: ID is outside the approved inventory`, "u"),
    );
  } finally {
    for (const relative of unexpectedFiles) {
      fs.rmSync(path.join(root, relative));
    }
  }

  rejects(
    "Proposed cannot ship",
    file(59, "short"),
    (s) => s.replace("Status: Accepted", "Status: Proposed"),
    /Accepted or Superseded/u,
  );
  rejects(
    "accepted decision drift",
    file(59, "long"),
    (s) => s.replace("A target SHALL", "A target MAY"),
    /Decision section changed|decision.*lock|changed.*decision|Decision changed/iu,
  );
  rejects(
    "Long structure",
    file(60, "long"),
    (s) => s.replace("## Context", "## Missing context"),
    /Context/u,
  );
  rejects(
    "measurement obligations",
    file(61, "long"),
    (s) => s.replace("## Adoption evidence", "## Missing adoption evidence"),
    /missing measurable testing section Adoption evidence/u,
  );
  rejects(
    "independent inline lineage",
    file(62, "guide"),
    (s) => `${s}\nDecision lineage: independent.\n`,
    /independent disposition must omit/u,
  );
  rejects(
    "detached catalog row",
    `${refs}/adr-catalog.md`,
    (s) => s.replace(/\n(?=\| AC-ADR-059)/u, "\n\n"),
    /headed Markdown table/u,
  );
  rejects(
    "detached matrix row",
    `${skill}/assets/setup-report-template.md`,
    (s) => s.replace(/\n(?=\| AC-ADR-059)/u, "\n\n"),
    /headed Markdown table/u,
  );
  rejects(
    "stale adoption count",
    `${skill}/assets/setup-report-template.md`,
    (s) =>
      s.replace(
        /Matrix row count: `(?<count>\d+)`/u,
        (_, count) => `Matrix row count: \`${Number(count) - 1}\``,
      ),
    /matrix|count/iu,
  );
  rejects(
    "missing metric denominator",
    `${skill}/assets/testing-outcome-receipt-template.md`,
    (s) => s.replace("Population/denominator", "Population"),
    /Population\/denominator/u,
  );
  rejects(
    "missing measurement state",
    `${skill}/assets/testing-outcome-receipt-template.md`,
    (s) => s.replaceAll("Measurement state", "Outcome label"),
    /Measurement state/u,
  );
  rejects(
    "wrong lineage disposition",
    "scripts/validation/architecture-compass/decision-lineage.json",
    (s) => {
      const value = JSON.parse(s);
      value.decisions.find((row) => row.id === "AC-ADR-062").disposition = "material";

      return JSON.stringify(value);
    },
    /lineage|relations/iu,
  );
  console.log(
    "Architecture Compass contract regressions passed: provider/repository baselines and 17 malformed candidates; real source untouched.",
  );
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
