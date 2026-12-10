const applyEnvironmentConnection = function applyEnvironmentConnection(next, env) {
  if (env.CODEX_GATEWAY_HOST) {
    next.server.host = env.CODEX_GATEWAY_HOST;
  }

  if (env.CODEX_GATEWAY_PORT) {
    next.server.port = Number(env.CODEX_GATEWAY_PORT);
  }

  if (env.CODEX_BIN) {
    next.codex.binary = env.CODEX_BIN;
  }

  if (env.CODEX_MODEL) {
    next.models.codex.codex_model = env.CODEX_MODEL;
  }

  if (env.CODEX_GATEWAY_WORKSPACE) {
    next.workspaces.default.path = env.CODEX_GATEWAY_WORKSPACE;
  }

  const envApiKey = env.CODEX_GATEWAY_API_KEY || env.CODEX_OPENAI_GATEWAY_KEY;

  if (envApiKey) {
    next.auth.bearer_tokens = [envApiKey];
  }
};

const applyEnvironmentPolicy = function applyEnvironmentPolicy(next, env) {
  if (env.CODEX_GATEWAY_AUTH === "disabled") {
    next.auth.enabled = false;
  }

  if (env.CODEX_GATEWAY_REQUEST_LOGGING === "1") {
    next.features.request_logging = true;
  }

  if (env.CODEX_GATEWAY_INCLUDE_USAGE === "1") {
    next.codex.include_usage = true;
  }

  if (env.CODEX_GATEWAY_INHERIT_ENV === "1") {
    next.codex.inherit_env = true;
  }

  if (env.CODEX_APPROVAL_POLICY) {
    next.codex.approval_policy = env.CODEX_APPROVAL_POLICY;
  }
};

const applyArguments = function applyArguments(next, args) {
  if (args.host) {
    next.server.host = args.host;
  }

  if (Number.isFinite(args.port)) {
    next.server.port = args.port;
  }

  if (args.codexBin) {
    next.codex.binary = args.codexBin;
  }

  if (args.model) {
    next.models.codex.codex_model = args.model;
  }

  if (args.workspace) {
    next.workspaces.default.path = args.workspace;
  }

  if (args.apiKey) {
    next.auth.bearer_tokens = [args.apiKey];
  }

  if (args.authDisabled) {
    next.auth.enabled = false;
  }
};

export const applyEnvAndArgs = function applyEnvAndArgs(config, args) {
  const next = structuredClone(config);
  const { env } = process;

  applyEnvironmentConnection(next, env);
  applyEnvironmentPolicy(next, env);
  applyArguments(next, args);

  return next;
};
