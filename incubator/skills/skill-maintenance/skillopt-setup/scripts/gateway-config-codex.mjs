export const normalizeCodexPolicy = function normalizeCodexPolicy(config, ensureBoolean) {
  for (const key of [
    "ignore_user_config",
    "ignore_rules",
    "skip_git_repo_check",
    "inherit_env",
    "include_usage",
  ]) {
    config.codex[key] = ensureBoolean(config.codex[key], `codex.${key}`);
  }

  if (!config.codex.ignore_user_config) {
    throw new Error("codex.ignore_user_config=false is unsupported for the strict gateway");
  }

  if (!config.codex.ignore_rules) {
    throw new Error("codex.ignore_rules=false is unsupported for the strict gateway");
  }

  if (config.codex.inherit_env) {
    throw new Error("codex.inherit_env=true is unsupported for the strict gateway");
  }
};

export const normalizeGatewayFeatures = function normalizeGatewayFeatures(config, ensureBoolean) {
  for (const key of [
    "streaming",
    "response_format_json_schema",
    "image_inputs",
    "prompt_logging",
    "request_logging",
  ]) {
    config.features[key] = ensureBoolean(config.features[key], `features.${key}`);
  }
};

export const normalizeCodexLimits = function normalizeCodexLimits(
  config,
  { ensurePositiveInteger, ensureNonNegativeInteger },
) {
  config.codex.default_timeout_seconds = ensurePositiveInteger(
    config.codex.default_timeout_seconds,
    "codex.default_timeout_seconds",
  );
  config.codex.max_timeout_seconds = ensurePositiveInteger(
    config.codex.max_timeout_seconds,
    "codex.max_timeout_seconds",
  );

  if (config.codex.max_timeout_seconds < config.codex.default_timeout_seconds) {
    throw new Error(
      "codex.max_timeout_seconds must be greater than or equal to codex.default_timeout_seconds",
    );
  }

  config.codex.max_concurrent_processes = ensurePositiveInteger(
    config.codex.max_concurrent_processes,
    "codex.max_concurrent_processes",
  );
  config.codex.max_queue_length = ensureNonNegativeInteger(
    config.codex.max_queue_length,
    "codex.max_queue_length",
  );
  config.codex.kill_grace_seconds = ensurePositiveInteger(
    config.codex.kill_grace_seconds,
    "codex.kill_grace_seconds",
  );
  config.codex.max_stdout_bytes = ensurePositiveInteger(
    config.codex.max_stdout_bytes,
    "codex.max_stdout_bytes",
  );
  config.codex.max_stderr_bytes = ensurePositiveInteger(
    config.codex.max_stderr_bytes,
    "codex.max_stderr_bytes",
  );

  if (!Array.isArray(config.codex.allowed_profiles)) {
    throw new TypeError("codex.allowed_profiles must be an array");
  }

  if (config.codex.allowed_profiles.length > 0) {
    throw new Error("codex.allowed_profiles must be empty for the strict gateway");
  }
};
