import { defaultRunProfile } from "./run-metadata.mjs";

const extractConfigValue = function extractConfigValue(text, key) {
  const match = text.match(new RegExp(`^[ \\t]*${key}:[ \\t]*['"]?([^'"\\n#]*)`, "mu"));

  return match?.[1]?.trim() || "unspecified";
};

const extractConfigLeafValue = function extractConfigLeafValue(text, key) {
  const matches = [...text.matchAll(new RegExp(`^[ \\t]+${key}:[ \\t]*['"]?([^'"\\n#]*)`, "gmu"))];

  return matches.at(-1)?.[1]?.trim() || "unspecified";
};

const pinState = function pinState(value) {
  const clean = String(value || "").trim();
  const envMatch = clean.match(/^\$\{(?<name>[A-Z0-9_]+)\}$/u);

  if (!clean || clean === "unspecified") {
    return "inherited default";
  }

  if (envMatch) {
    return process.env[envMatch.groups.name] ? `${clean} present` : `${clean} missing`;
  }

  return clean;
};

export const resolveExecutionMode = function resolveExecutionMode(resolvedConfig, configYaml) {
  if (resolvedConfig.reflection_backend === "codex_cli") {
    return "codex-cli-all";
  }

  if (
    resolvedConfig.target_backend === "codex_exec" ||
    configYaml.includes("target_backend: codex_exec")
  ) {
    return "hybrid-codex-target";
  }

  return "native-provider";
};

export const summarizeBackends = function summarizeBackends(
  resolvedConfig,
  configYaml,
  executionMode,
) {
  const targetBackend =
    resolvedConfig.target_backend || extractConfigValue(configYaml, "target_backend");

  const judgeBackend =
    resolvedConfig.judge_backend || extractConfigValue(configYaml, "judge_backend");

  const optimizerBackend =
    executionMode === "codex-cli-all"
      ? "adapter-managed codex_cli"
      : resolvedConfig.optimizer_backend || extractConfigValue(configYaml, "optimizer_backend");

  return { targetBackend, judgeBackend, optimizerBackend };
};

export const summarizeParity = function summarizeParity(
  manifest,
  resolvedConfig,
  configYaml,
  executionMode,
) {
  const data = manifest.data ?? {};
  const fallbackProfile = defaultRunProfile(executionMode);

  const rawRunProfile = [
    data.runProfile,
    data.run_profile,
    resolvedConfig.run_profile,
    extractConfigValue(configYaml, "run_profile"),
  ].find(Boolean);

  const runProfile =
    rawRunProfile === "<run-profile>" ? fallbackProfile : (rawRunProfile ?? fallbackProfile);

  const fallbackStatus = executionMode === "codex-cli-all" ? "exploratory" : "not recorded";

  const officialParityStatus =
    [data.officialParityStatus, data.official_parity_status].find(Boolean) ?? fallbackStatus;

  const officialParityGaps =
    [data.officialParityGaps, data.official_parity_gaps].find(Boolean) ?? [];

  const upstreamBehaviorBypassed =
    [data.upstreamBehaviorBypassed, data.upstream_behavior_bypassed].find(Boolean) ?? [];

  return { runProfile, officialParityStatus, officialParityGaps, upstreamBehaviorBypassed };
};

export const summarizeModelPins = function summarizeModelPins(resolvedConfig, configYaml) {
  const keys = ["optimizer", "target", "codex_cli_judge_model", "codex_cli_reflection_model"];

  return Object.fromEntries(
    keys.map((key) => [
      key,
      pinState(resolvedConfig[key] || extractConfigLeafValue(configYaml, key)),
    ]),
  );
};

export const summarizeDefaults = function summarizeDefaults(
  resolvedConfig,
  configYaml,
  executionMode,
) {
  const keys = [
    "num_epochs",
    "batch_size",
    "workers",
    "learning_rate",
    "min_learning_rate",
    "lr_scheduler",
    "use_slow_update",
    "use_meta_skill",
  ];

  const values = Object.fromEntries(
    keys.map((key) => [key, resolvedConfig[key] || extractConfigValue(configYaml, key)]),
  );

  return {
    ...values,
    scale_down_reason:
      executionMode === "hybrid-codex-target"
        ? "Hybrid Codex CLI target rollouts use smaller batch/workers than the upstream provider-backed default."
        : "",
  };
};
