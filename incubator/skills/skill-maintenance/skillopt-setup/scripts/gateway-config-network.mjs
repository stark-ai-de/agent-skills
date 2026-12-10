import { isNonemptyString } from "./gateway-config-values.mjs";

const isLoopbackHost = function isLoopbackHost(host) {
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
};

export const normalizeGatewayServer = function normalizeGatewayServer(config, context) {
  const { ensurePositiveInteger, ensureBoolean, defaultBodyLimitBytes, defaultPromptLimitChars } =
    context;

  config.server.port = ensurePositiveInteger(config.server.port, "server.port");

  if (!Number.isInteger(config.server.request_body_limit_bytes)) {
    config.server.request_body_limit_bytes = defaultBodyLimitBytes;
  }

  config.server.request_body_limit_bytes = ensurePositiveInteger(
    config.server.request_body_limit_bytes,
    "server.request_body_limit_bytes",
  );

  if (!Number.isInteger(config.server.max_prompt_chars)) {
    config.server.max_prompt_chars = defaultPromptLimitChars;
  }

  config.server.max_prompt_chars = ensurePositiveInteger(
    config.server.max_prompt_chars,
    "server.max_prompt_chars",
  );
  config.server.cors.enabled = ensureBoolean(config.server.cors.enabled, "server.cors.enabled");
  config.auth.enabled = ensureBoolean(config.auth.enabled, "auth.enabled");
};

export const normalizeGatewayAuth = function normalizeGatewayAuth(config) {
  if (!isLoopbackHost(config.server.host)) {
    throw new Error(
      "Non-loopback bindings are disabled without an external OS/container filesystem and resource boundary",
    );
  }

  if (
    config.auth.enabled &&
    (!Array.isArray(config.auth.bearer_tokens) || config.auth.bearer_tokens.length === 0)
  ) {
    throw new Error(
      "Auth is enabled; set CODEX_GATEWAY_API_KEY, CODEX_OPENAI_GATEWAY_KEY, --api-key, or auth.bearer_tokens",
    );
  }

  config.auth.bearer_tokens = (config.auth.bearer_tokens || []).filter((token) =>
    isNonemptyString(token),
  );

  if (config.auth.enabled && config.auth.bearer_tokens.length === 0) {
    throw new Error("Auth is enabled; bearer tokens must be non-empty strings");
  }
};
