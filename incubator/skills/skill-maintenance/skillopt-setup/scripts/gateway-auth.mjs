import { timingSafeEqual } from "node:crypto";

import { isString } from "./gateway-config-values.mjs";

const safeTokenEqual = function safeTokenEqual(actual, expected) {
  if (!isString(actual) || !isString(expected)) {
    return false;
  }

  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length === 0 || actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(actualBuffer, expectedBuffer);
};

export const requireAuth = function requireAuth(config, req, GatewayError) {
  if (!config.auth.enabled) {
    return;
  }

  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : "";

  if (!config.auth.bearer_tokens.some((allowedToken) => safeTokenEqual(token, allowedToken))) {
    throw new GatewayError(401, "Invalid authentication credentials", "invalid_api_key");
  }
};

