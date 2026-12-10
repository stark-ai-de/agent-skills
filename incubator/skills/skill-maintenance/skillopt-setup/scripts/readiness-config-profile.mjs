import { defaultRunProfile } from "./run-metadata.mjs";
import fs from "node:fs";
import path from "node:path";
import { extractYamlLeafValue, extractYamlValue, pinState } from "./readiness-config-values.mjs";

const configFields = {
  env_out_root: "out_root",
  split_dir: "split_dir",
  visual_eval_policy: "visual_eval_policy",
  train_num_epochs: "num_epochs",
  train_batch_size: "batch_size",
  workers: "workers",
  tool_rollout_for_visual_assertions: "tool_rollout_for_visual_assertions",
  require_drawio_cli_for_visual_rollouts: "require_drawio_cli_for_visual_rollouts",
  visual_exec_timeout: "visual_exec_timeout",
  gradient_minibatch_size: "minibatch_size",
  gradient_analyst_workers: "analyst_workers",
  optimizer_learning_rate: "learning_rate",
  optimizer_min_learning_rate: "min_learning_rate",
  optimizer_lr_scheduler: "lr_scheduler",
  optimizer_use_slow_update: "use_slow_update",
  optimizer_slow_update_samples: "slow_update_samples",
  optimizer_slow_update_gate_with_selection: "slow_update_gate_with_selection",
  optimizer_use_meta_skill: "use_meta_skill",
  optimizer_use_skill_aware_reflection: "use_skill_aware_reflection",
  optimizer_skill_aware_appendix_source: "skill_aware_appendix_source",
  optimizer_skill_aware_consolidate_threshold: "skill_aware_consolidate_threshold",
  evaluation_use_gate: "use_gate",
  evaluation_eval_test: "eval_test",
  target_backend: "target_backend",
  optimizer_backend: "optimizer_backend",
  judge_backend: "judge_backend",
  reflection_backend: "reflection_backend",
};

export const readText = function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
};

export const configPathForMode = function configPathForMode(skillName, mode, { root, skillRoot }) {
  const workConfig = skillName
    ? path.join(root, ".agents/skillopt-work", skillName, "configs", `agent-skills.${mode}.yaml`)
    : null;

  return workConfig && fs.existsSync(workConfig)
    ? workConfig
    : path.join(skillRoot, "assets/agent-skills-benchmark", `config.${mode}.yaml`);
};

export const configProfile = function configProfile(skillName, mode, { root, skillRoot }) {
  const configPath = configPathForMode(skillName, mode, { root, skillRoot });
  const text = readText(configPath);
  const configuredProfile = extractYamlValue(text, "run_profile");

  const values = Object.fromEntries(
    Object.entries(configFields).map(([field, key]) => [field, extractYamlValue(text, key)]),
  );

  values.run_profile =
    configuredProfile && configuredProfile !== "<run-profile>"
      ? configuredProfile
      : defaultRunProfile(mode);
  values.codex_exec_path = extractYamlValue(text, "codex_exec_path") || "codex";
  values.scale_down_reason =
    mode === "hybrid-codex-target"
      ? "Hybrid Codex CLI target rollouts use smaller batch/workers than the upstream provider-backed default."
      : "";

  const modelPins = {
    optimizer: pinState(extractYamlLeafValue(text, "optimizer")),
    target: pinState(extractYamlLeafValue(text, "target")),
    codex_cli_judge_model: pinState(extractYamlLeafValue(text, "codex_cli_judge_model")),
    codex_cli_reflection_model: pinState(extractYamlLeafValue(text, "codex_cli_reflection_model")),
  };

  return {
    path: path.relative(root, configPath).replaceAll("\\", "/"),
    values,
    modelPins,
  };
};
