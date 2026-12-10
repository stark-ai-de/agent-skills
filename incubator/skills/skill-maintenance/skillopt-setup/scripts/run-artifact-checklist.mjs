import fs from "node:fs";
import path from "node:path";
import { relative } from "./run-artifact-config.mjs";

const DEFAULT_REQUIRED = ["config.json", "history.json", "runtime_state.json", "best_skill.md"];

export const artifactExpectations = function artifactExpectations(skillName, configInfo) {
  const outRoot =
    configInfo.values.env_out_root ||
    (skillName ? `.agents/skillopt-work/${skillName}/outputs/run-unknown` : "");

  return [...DEFAULT_REQUIRED, "steps/", "skills/", "training.log"].map(
    (name) => `${outRoot.replace(/\/$/u, "")}/${name}`,
  );
};

const artifact = function artifact({ root, runDir }, name, required = true, note = "") {
  const file = path.join(runDir, name);

  return {
    name,
    path: relative(root, file),
    exists: fs.existsSync(file),
    required,
    note,
  };
};

const directoryArtifact = function directoryArtifact({ root, runDir }, name, required, note) {
  const file = path.join(runDir, name);

  return {
    name: `${name}/`,
    path: relative(root, file),
    exists: fs.existsSync(file) && fs.statSync(file).isDirectory(),
    required,
    note,
  };
};

export const artifactChecklist = function artifactChecklist(
  location,
  { useSlowUpdate, useMetaSkill },
) {
  return [
    ...DEFAULT_REQUIRED.map((name) => artifact(location, name)),
    directoryArtifact(location, "steps", true, "per-step SkillOpt artifacts"),
    directoryArtifact(location, "skills", true, "skill snapshots"),
    artifact(location, "training.log", false, "terminal tee log"),
    artifact(location, "eval-only.log", false, "eval-only proof log"),
    directoryArtifact(
      location,
      "slow_update",
      useSlowUpdate,
      useSlowUpdate ? "required because use_slow_update is enabled" : "not enabled",
    ),
    directoryArtifact(
      location,
      "meta_skill",
      useMetaSkill,
      useMetaSkill ? "required because use_meta_skill is enabled" : "not enabled",
    ),
  ];
};

export const artifactMessages = function artifactMessages(artifacts, root, runDir, configPath) {
  const blockers = [];
  const warnings = [];

  if (!fs.existsSync(runDir)) {
    blockers.push(`run directory missing: ${relative(root, runDir)}`);
  }

  for (const { required, exists, name } of artifacts) {
    if (exists) {
      continue;
    }

    if (required) {
      blockers.push(`missing ${name}`);
    } else {
      warnings.push(`optional ${name} not present`);
    }
  }

  if (!configPath) {
    warnings.push("config YAML path could not be resolved");
  }

  return { blockers, warnings };
};
