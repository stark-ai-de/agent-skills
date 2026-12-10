import { z } from "zod";

export const MAX_FORM_BYTES = 16 * 1024;
export const SCOPES = Object.freeze(["ads:read", "ads:write", "offline_access"]);
const scopeTextSchema = z.string().max(256);

export const uniqueParameters = function uniqueParameters(params) {
  const result = Object.create(null);

  for (const [key, value] of params) {
    if (Object.hasOwn(result, key)) {
      throw new Error("Duplicate parameter");
    }

    result[key] = value;
  }

  return result;
};

export const parseScopes = function parseScopes(text, fallback = ["ads:read"]) {
  if (text === undefined) {
    return fallback;
  }

  const parsed = scopeTextSchema.safeParse(text);

  if (!parsed.success) {
    return null;
  }

  const parts = [...new Set(parsed.data.split(" ").filter(Boolean))];

  if (!parts.includes("ads:read") || parts.some((scope) => !SCOPES.includes(scope))) {
    return null;
  }

  return SCOPES.filter((scope) => parts.includes(scope));
};
