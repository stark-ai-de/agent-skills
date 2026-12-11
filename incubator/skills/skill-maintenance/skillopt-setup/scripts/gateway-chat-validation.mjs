import { isJsonObject, isNonemptyString } from "./gateway-config-values.mjs";
import { createContentToText } from "./gateway-chat-content.mjs";
import { createOptionValidator } from "./gateway-chat-options.mjs";

const allowedMessageRoles = new Set(["system", "developer", "user", "assistant"]);

export const createChatValidation = function createChatValidation(GatewayError) {
  const contentToText = createContentToText(GatewayError);
  const validateOptions = createOptionValidator(GatewayError);

  const validateMessage = function validateMessage(config, message, index) {
    if (!isJsonObject(message)) {
      throw new GatewayError(
        422,
        `messages[${index}] must be an object`,
        "invalid_message",
        "messages",
      );
    }

    if (!allowedMessageRoles.has(message.role)) {
      throw new GatewayError(
        400,
        `Unsupported message role: ${message.role}`,
        "invalid_role",
        "messages",
      );
    }

    contentToText(config, message.content, `messages[${index}].content`);
  };

  const validateChatPayload = function validateChatPayload(config, payload) {
    if (!isJsonObject(payload)) {
      throw new GatewayError(400, "request body must be an object", "invalid_request");
    }

    validateOptions(config, payload);

    if (!isNonemptyString(payload.model)) {
      throw new GatewayError(400, "model must be a string", "invalid_model", "model");
    }

    if (!Object.hasOwn(config.models, payload.model)) {
      throw new GatewayError(404, `Unknown model: ${payload.model}`, "model_not_found", "model");
    }

    if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
      throw new GatewayError(
        400,
        "messages must be a non-empty array",
        "invalid_messages",
        "messages",
      );
    }

    for (const [index, message] of payload.messages.entries()) {
      validateMessage(config, message, index);
    }
  };

  return { contentToText, validateChatPayload };
};
