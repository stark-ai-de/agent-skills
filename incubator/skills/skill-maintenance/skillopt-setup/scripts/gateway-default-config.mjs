export const gatewayLimits = {
  defaultBodyLimitBytes: 1024 * 1024,
  defaultPromptLimitChars: 200_000,
  defaultMaxStdoutBytes: 10 * 1024 * 1024,
  defaultMaxStderrBytes: 64 * 1024,
};

export const defaultConfig = function defaultConfig() {
  return {
    server: {
      host: "127.0.0.1",
      port: 5050,
      request_body_limit_bytes: gatewayLimits.defaultBodyLimitBytes,
      max_prompt_chars: gatewayLimits.defaultPromptLimitChars,
      cors: { enabled: false, allowed_origins: [] },
    },
    auth: { enabled: true, bearer_tokens: [] },
    codex: {
      binary: "codex",
      default_timeout_seconds: 300,
      max_timeout_seconds: 900,
      max_concurrent_processes: 1,
      max_queue_length: 10,
      kill_grace_seconds: 3,
      max_stdout_bytes: gatewayLimits.defaultMaxStdoutBytes,
      max_stderr_bytes: gatewayLimits.defaultMaxStderrBytes,
      allowed_profiles: [],
      approval_policy: "never",
      ignore_user_config: true,
      ignore_rules: true,
      skip_git_repo_check: true,
      inherit_env: false,
      include_usage: false,
    },
    workspaces: {
      default: { path: process.cwd(), allow_write: false },
    },
    models: {
      codex: {
        codex_model: process.env.CODEX_MODEL || "gpt-5.5",
        workspace: "default",
        sandbox: "read-only",
        profile: "",
      },
    },
    features: {
      streaming: true,
      response_format_json_schema: true,
      image_inputs: false,
      prompt_logging: false,
      request_logging: false,
    },
  };
};

