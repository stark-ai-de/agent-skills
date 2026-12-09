import fs from "node:fs";
import path from "node:path";

const skillName = "live-patch-skill";

const trainPatch = `_ENV_REGISTRY = {}
def _register_builtins():
    try:
        from skillopt.envs.agent_skills.adapter import AgentSkillsAdapter
        _ENV_REGISTRY["agent_skills"] = AgentSkillsAdapter
    except ImportError:
        pass
`;

const configPatch = `import os
_ENV_PLACEHOLDER_ALLOWLIST = frozenset({"SKILLOPT_OPTIMIZER_MODEL", "SKILLOPT_TARGET_MODEL", "SKILLOPT_JUDGE_MODEL", "SKILLOPT_REFLECTION_MODEL"})
def _expand_safe_env_placeholders(cfg):
    env_name = "SKILLOPT_OPTIMIZER_MODEL"
    if env_name in _ENV_PLACEHOLDER_ALLOWLIST and os.environ.get(env_name):
        return os.environ[env_name]
    return cfg
cfg = _expand_safe_env_placeholders(cfg)
`;

const trainerPatch = `import math
requested_steps_per_epoch = int(cfg.get("steps_per_epoch", 0) or 0)
auto_steps_per_epoch = math.ceil(train_size / (batch_size * accumulation))
steps_per_epoch = requested_steps_per_epoch if requested_steps_per_epoch > 0 else auto_steps_per_epoch
batches_per_epoch = steps_per_epoch * accumulation
total_steps = num_epochs * steps_per_epoch
steps_source = "configured" if requested_steps_per_epoch > 0 else "auto"
`;

export const writeClone = (tempRepo, clone, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary live-patch skill used only by the SkillOpt validator.
---

# Live Patch Skill
`,
  );
  writeFile(path.join(tempRepo, "skill-evals", skillName, "README.md"), "# Eval proof\n");
  writeFile(path.join(clone, "scripts/train.py"), trainPatch);
  writeFile(path.join(clone, "scripts/eval_only.py"), trainPatch);
  writeFile(path.join(clone, "skillopt/config.py"), configPatch);
  writeFile(path.join(clone, "skillopt/engine/trainer.py"), trainerPatch);
};

export const writeManifest = ({ tempRepo, commit, assetRoot, writeFile }) => {
  const config = fs
    .readFileSync(path.join(assetRoot, "config.codex-cli-all.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "exploratory")
    .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/data`)
    .replaceAll("<visual-eval-policy>", "text-only");

  writeFile(
    path.join(
      tempRepo,
      ".agents/skillopt-work",
      skillName,
      "configs/agent-skills.codex-cli-all.yaml",
    ),
    config,
  );
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "adapter-manifest.json"),
    `${JSON.stringify(
      {
        target_skill: skillName,
        mode: "codex-cli-all",
        run_profile: "exploratory",
        skillopt_commit: commit,
        registry_patch: { status: "ready" },
        installed_files: [],
      },
      null,
      2,
    )}\n`,
  );
};

export const patchesByPath = new Map([
  ["scripts/train.py", trainPatch],
  ["skillopt/config.py", configPatch],
  ["skillopt/engine/trainer.py", trainerPatch],
]);
