import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { equal, fail } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hasPython3 } from "./readiness-command.mjs";

const workspaceSeedFiles = [
  ["package.json", "{}\n"],
  ["AGENTS.md", "# Agent Instructions\n"],
  [
    "skills/codex-operations/codex-spec-interviewer/SKILL.md",
    `---
name: codex-spec-interviewer
description: Temporary skill used only by the SkillOpt validator.
---

# Codex Spec Interviewer
`,
  ],
  ["skills/codex-operations/codex-spec-interviewer/references/spec-rubric.md", "# Spec Rubric\n"],
  [
    "skills/codex-operations/codex-spec-interviewer/assets/spec-template.standard.md",
    "# Standard Spec\n",
  ],
  ["skills/codex-operations/codex-spec-interviewer/agents/spec-agent.md", "# Spec Agent\n"],
  ["skills/codex-operations/codex-spec-interviewer/scripts/helper.mjs", "console.log('helper');\n"],
  ["skill-evals/codex-spec-interviewer/fixtures/input.md", "# Fixture\n"],
];

const checkSeed = ({ tempRepo, workspace, template, python }, assertIncludes) => {
  const seed = spawnSync("python3", ["-c", python], {
    cwd: tempRepo,
    env: {
      ...process.env,
      ROLLOUT_TEMPLATE: template,
      ROLLOUT_WORKSPACE: workspace,
    },
    encoding: "utf-8",
    timeout: 30_000,
  });

  if (seed.status !== 0) {
    fail(`rollout workspace seeding smoke failed: ${seed.status}\n${seed.stdout}\n${seed.stderr}`);
  }

  const parsed = JSON.parse(seed.stdout);

  const seededFiles = new Set(parsed.files);

  const missingFile = [
    "agents/spec-agent.md",
    "assets/spec-template.standard.md",
    "fixtures/input.md",
    "references/spec-rubric.md",
    "scripts/helper.mjs",
  ].find((file) => !seededFiles.has(file));

  equal(
    missingFile,
    undefined,
    `rollout workspace seeding did not copy ${missingFile}: ${seed.stdout}`,
  );

  for (const needle of [
    "./agents/ from the target skill package",
    "./assets/ from the target skill package",
    "./references/ from the target skill package",
    "./scripts/ from the target skill package",
    "./fixtures/input.md copied from skill-evals/codex-spec-interviewer/fixtures/input.md",
  ]) {
    assertIncludes("rollout workspace seeding note", parsed.note, needle);
  }
};

const checkContainment = ({ tempRepo, template }, writeFile) => {
  const outsideFixture = path.join(path.dirname(tempRepo), `${path.basename(tempRepo)}-outside.md`);

  writeFile(outsideFixture, "outside\n");

  const symlinkFixture = path.join(
    tempRepo,
    "skill-evals/codex-spec-interviewer/fixtures/symlink.md",
  );

  fs.symlinkSync(outsideFixture, symlinkFixture);

  const fixturePolicyPython = fs.readFileSync(
    new URL("rollout-fixture-policy.py", import.meta.url),
    "utf-8",
  );

  const fixturePolicy = spawnSync("python3", ["-c", fixturePolicyPython], {
    cwd: tempRepo,
    env: { ...process.env, ROLLOUT_TEMPLATE: template },
    encoding: "utf-8",
    timeout: 30_000,
  });

  fs.rmSync(outsideFixture, { force: true });

  if (fixturePolicy.status !== 0) {
    fail(
      `rollout fixture containment smoke failed: ${fixturePolicy.status}\n${fixturePolicy.stdout}\n${fixturePolicy.stderr}`,
    );
  }

  const rejectedFixtures = JSON.parse(fixturePolicy.stdout);

  if (rejectedFixtures.length !== 3) {
    fail(
      `rollout fixture containment accepted an absolute, parent, or symlink path: ${fixturePolicy.stdout}`,
    );
  }
};

const checkAmbiguous = ({ tempRepo, template, python }, { writeFile, assertIncludes }) => {
  writeFile(
    path.join(tempRepo, "incubator/skills/codex-operations/codex-spec-interviewer/SKILL.md"),
    `---
name: codex-spec-interviewer
description: Duplicate skill used only by the SkillOpt validator.
---

# Duplicate
`,
  );

  const ambiguous = spawnSync("python3", ["-c", python], {
    cwd: tempRepo,
    env: {
      ...process.env,
      ROLLOUT_TEMPLATE: template,
      ROLLOUT_WORKSPACE: path.join(tempRepo, "ambiguous-workspace"),
    },
    encoding: "utf-8",
    timeout: 30_000,
  });

  if (ambiguous.status !== 0) {
    fail(
      `rollout ambiguous workspace seeding smoke failed: ${ambiguous.status}\n${ambiguous.stdout}\n${ambiguous.stderr}`,
    );
  }

  const ambiguousParsed = JSON.parse(ambiguous.stdout);
  assertIncludes(
    "ambiguous rollout workspace seeding note",
    ambiguousParsed.note,
    "Multiple target skill packages named 'codex-spec-interviewer' were found",
  );
  assertIncludes(
    "ambiguous rollout workspace seeding note",
    ambiguousParsed.note,
    "Cannot seed rollout helpers safely.",
  );
};

export const validateRolloutWorkspaceSeedingContract =
  function validateRolloutWorkspaceSeedingContract({ assetRoot, writeFile, assertIncludes }) {
    if (!hasPython3()) {
      console.warn("python3 unavailable; skipping SkillOpt rollout workspace seeding smoke");

      return;
    }

    const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-rollout-seed-"));
    const workspace = path.join(tempRepo, "rollout-workspace");
    const template = path.join(assetRoot, "rollout.py.template");

    try {
      for (const [relative, content] of workspaceSeedFiles) {
        writeFile(path.join(tempRepo, relative), content);
      }

      const python = fs.readFileSync(
        new URL("rollout-workspace-seed.py", import.meta.url),
        "utf-8",
      );

      const fixture = { tempRepo, workspace, template, python };

      checkSeed(fixture, assertIncludes);
      checkContainment(fixture, writeFile);
      checkAmbiguous(fixture, { writeFile, assertIncludes });
    } finally {
      fs.rmSync(tempRepo, { recursive: true, force: true });
    }
  };
