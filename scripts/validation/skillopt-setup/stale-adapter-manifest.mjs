import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseTemplateSpec } from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/readiness-adapter-manifest.mjs";

const skillName = "stale-skill";
const agentSkills = ".agents/tools/SkillOpt/skillopt/envs/agent_skills";
const adapter = `${agentSkills}/adapter.py`;
const reflector = `${agentSkills}/codex_cli_reflector.py`;
const evaluator = `${agentSkills}/evaluator.py`;
const sourceTemplate = "templates/adapter.py";

const writeSkillFixture = (directory, writeFile) => {
  writeFile(path.join(directory, "package.json"), "{}\n");
  writeFile(path.join(directory, "AGENTS.md"), "# Agent Instructions\n");
  writeFile(path.join(directory, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(directory, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the SkillOpt validator.
---

# Stale Skill
`,
  );
  writeFile(
    path.join(directory, "skill-evals", skillName, "cases/example.md"),
    `# Example

## Should Trigger

Yes.

## Prompt

Prepare SkillOpt.

## Deterministic Assertions

- contains: SkillOpt
`,
  );
};

const writeAdapterFixture = (directory, { assetRoot, writeFile }) => {
  const adapterText = "# adapter template\n";
  writeFile(path.join(directory, sourceTemplate), adapterText);
  writeFile(path.join(directory, adapter), adapterText);
  writeFile(path.join(directory, reflector), "# codex-cli local truncation\n");
  writeFile(path.join(directory, evaluator), "# evaluator\n");
  fs.mkdirSync(path.join(directory, ".agents/tools/SkillOpt/.venv"), { recursive: true });

  const config = fs
    .readFileSync(path.join(assetRoot, "config.codex-cli-all.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "exploratory");

  const work = path.join(directory, ".agents/skillopt-work", skillName);
  writeFile(path.join(work, "configs/agent-skills.codex-cli-all.yaml"), config);

  const manifest = {
    registry_patch: { status: "ready" },
    installed_files: [adapter, reflector, evaluator],
    template_sources: { [adapter]: { source: sourceTemplate } },
  };

  writeFile(path.join(work, "adapter-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
};

const runStrictReadiness = (directory, skillRoot) =>
  spawnSync(
    process.execPath,
    [
      path.join(skillRoot, "scripts/check-skillopt-readiness.mjs"),
      "--skill",
      skillName,
      "--mode",
      "codex-cli-all",
      "--run-profile",
      "exploratory",
      "--strict-training-ready",
      "--no-codex-probe",
      "--json",
    ],
    { cwd: directory, encoding: "utf-8", timeout: 30_000 },
  );

const assertIdentityWarnings = (warnings) => {
  for (const needle of [
    "missing target identity",
    "missing mode identity",
    "missing run profile identity",
  ]) {
    if (!warnings.some((warning) => warning.includes(needle))) {
      throw new Error(`stale adapter manifest did not warn about ${needle}`);
    }
  }
};

const assertRefreshRequired = ({ status, stdout }) => {
  if (status === 0) {
    throw new Error("stale adapter manifest strict readiness unexpectedly passed");
  }

  const parsed = JSON.parse(stdout);

  if (parsed.adapterManifestCheck?.status !== "refresh_required") {
    throw new Error(
      `stale adapter manifest expected refresh_required, got ${parsed.adapterManifestCheck?.status}`,
    );
  }

  assertIdentityWarnings(parsed.adapterManifestCheck.warnings);

  if (!parsed.trainingBlockers?.includes("adapter manifest/config refresh required")) {
    throw new Error("stale adapter manifest did not block strict training readiness");
  }
};

export const validateStaleAdapterManifestBlocksTraining = (context) => {
  for (const spec of [new Date(0), /fixture/u, Object.create(null)]) {
    assert.deepEqual(parseTemplateSpec(spec), {
      source: spec.source,
      replacements: spec.replacements || {},
    });
  }

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-stale-manifest-"));

  try {
    writeSkillFixture(directory, context.writeFile);
    writeAdapterFixture(directory, context);
    assertRefreshRequired(runStrictReadiness(directory, context.skillRoot));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
