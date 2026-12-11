#!/usr/bin/env node
import { defaultConfig, gatewayLimits } from "./gateway-default-config.mjs";
import { createServer } from "./gateway-server.mjs";
import { parseArgs, printUsage } from "./gateway-cli.mjs";

import { mergeConfig, readConfigFile } from "./gateway-config-file.mjs";
import { normalizeGatewayAuth, normalizeGatewayServer } from "./gateway-config-network.mjs";
import {
  normalizeCodexLimits,
  normalizeCodexPolicy,
  normalizeGatewayFeatures,
} from "./gateway-config-codex.mjs";
import {
  normalizeGatewayModels,
  normalizeGatewayWorkspaces,
} from "./gateway-config-workspaces.mjs";
import { applyEnvAndArgs } from "./gateway-config-overrides.mjs";
import { createChatValidation } from "./gateway-chat-validation.mjs";

const safeSandboxes = new Set(["read-only"]);

class GatewayError extends Error {
  constructor(status, message, code, ...details) {
    super(message);
    const [param = null, type = "invalid_request_error"] = details;

    this.name = "GatewayError";
    this.status = status;
    this.code = code;
    this.param = param;
    this.type = type;
  }
}

const { contentToText, validateChatPayload } = createChatValidation(GatewayError);

const ensurePositiveInteger = function ensurePositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }

  return value;
};

const ensureNonNegativeInteger = function ensureNonNegativeInteger(value, name) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }

  return value;
};

const ensureBoolean = function ensureBoolean(value, name, fallback) {
  if (value === undefined && fallback !== undefined) {
    return fallback;
  }

  if (value !== true && value !== false) {
    throw new TypeError(`${name} must be a boolean`);
  }

  return value;
};

const normalizeConfig = function normalizeConfig(config) {
  normalizeGatewayServer(config, {
    ensurePositiveInteger,
    ensureBoolean,
    ...gatewayLimits,
  });

  normalizeCodexPolicy(config, ensureBoolean);
  normalizeGatewayFeatures(config, ensureBoolean);

  normalizeGatewayAuth(config);

  normalizeCodexLimits(config, { ensurePositiveInteger, ensureNonNegativeInteger });

  normalizeGatewayWorkspaces(config, ensureBoolean);
  normalizeGatewayModels(config, safeSandboxes);

  return config;
};

const main = function main() {
  try {
    const args = parseArgs(process.argv.slice(2), GatewayError);

    if (args.help) {
      printUsage();

      return;
    }

    const configPath = args.config || process.env.CODEX_GATEWAY_CONFIG;

    const config = normalizeConfig(
      applyEnvAndArgs(mergeConfig(defaultConfig(), readConfigFile(configPath)), args),
    );

    const server = createServer(config, {
      GatewayError,
      safeSandboxes,
      contentToText,
      validateChatPayload,
    });
    server.listen(config.server.port, config.server.host, () => {
      console.error(
        `codex-local-openai-chat-gateway listening on http://${config.server.host}:${config.server.port}/v1`,
      );
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
};

main();
