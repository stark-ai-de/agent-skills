import { isJsonObject, isString } from "./gateway-config-values.mjs";

const contentPart = function contentPart(config, part, { index, param, GatewayError }) {
  if (!isJsonObject(part) && !Array.isArray(part)) {
    throw new GatewayError(
      422,
      `content part ${index} must be an object`,
      "invalid_content",
      param,
    );
  }

  if (part.type === "text" && isString(part.text)) {
    return part.text;
  }

  if (part.type === "image_url" || part.type === "input_image") {
    if (!config.features.image_inputs) {
      throw new GatewayError(
        400,
        "image inputs are disabled by gateway config",
        "unsupported_feature",
        param,
      );
    }

    throw new GatewayError(
      400,
      "image inputs are not implemented in v0.1",
      "unsupported_feature",
      param,
    );
  }

  throw new GatewayError(
    422,
    `unsupported content part type: ${part.type}`,
    "invalid_content",
    param,
  );
};

export const createContentToText = function createContentToText(GatewayError) {
  return function contentToText(config, content, param) {
    if (isString(content)) {
      return content;
    }

    if (!Array.isArray(content)) {
      throw new GatewayError(
        422,
        "message content must be a string or content part array",
        "invalid_content",
        param,
      );
    }

    const parts = [];

    for (const [index, part] of content.entries()) {
      parts.push(contentPart(config, part, { index, param, GatewayError }));
    }

    return parts.join("\n");
  };
};
