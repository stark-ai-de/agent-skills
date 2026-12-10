import { isJsonObject } from "./gateway-config-values.mjs";

const allowedResponseFormats = new Set(["text", "json_object", "json_schema"]);

const validateBasicOptions = function validateBasicOptions(config, payload, GatewayError) {
  if (payload.n !== undefined && payload.n !== 1) {
    throw new GatewayError(400, "Only n=1 is supported", "unsupported_n", "n");
  }

  if (payload.tools !== undefined || payload.tool_choice !== undefined) {
    throw new GatewayError(
      400,
      "Tool calling is not supported by this gateway",
      "unsupported_feature",
    );
  }

  if (payload.logprobs !== undefined) {
    throw new GatewayError(
      400,
      "logprobs is not supported by this gateway",
      "unsupported_feature",
      "logprobs",
    );
  }

  if (payload.stream === true && !config.features.streaming) {
    throw new GatewayError(
      400,
      "stream=true is disabled by gateway config",
      "unsupported_feature",
      "stream",
    );
  }
};

const validateResponseFormat = function validateResponseFormat(format, GatewayError) {
  if (format === undefined) {
    return;
  }

  if (!isJsonObject(format)) {
    throw new GatewayError(
      400,
      "response_format must be an object",
      "invalid_response_format",
      "response_format",
    );
  }

  if (!allowedResponseFormats.has(format.type)) {
    throw new GatewayError(
      400,
      `Unsupported response_format.type: ${format.type}`,
      "invalid_response_format",
      "response_format",
    );
  }
};

export const createOptionValidator = function createOptionValidator(GatewayError) {
  return (config, payload) => {
    validateBasicOptions(config, payload, GatewayError);
    validateResponseFormat(payload.response_format, GatewayError);
  };
};
