import { isPrimitiveString } from "./readiness-fixture-paths.mjs";

const isSensitiveQueryKey = function isSensitiveQueryKey(key) {
  const normalized = String(key || "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/gu, "");

  return (
    [
      "apikey",
      "accesskey",
      "accesstoken",
      "authorization",
      "auth",
      "credential",
      "password",
      "passwd",
      "secret",
      "signature",
      "sig",
      "token",
    ].includes(normalized) ||
    /(?:accesstoken|securitytoken|credential|password|secret|signature)$/u.test(
      normalized,
    )
  );
};

export const sanitizeDisplayUrl = function sanitizeDisplayUrl(value) {
  try {
    const url = new URL(String(value || ""));
    url.username = "";
    url.password = "";

    for (const key of new URLSearchParams(url.search).keys()) {
      if (isSensitiveQueryKey(key)) {
        url.searchParams.set(key, "[redacted]");
      }
    }

    if (url.hash) {
      url.hash = "#redacted";
    }

    return url.toString();
  } catch {
    return String(value || "")
      .replaceAll(/(?<scheme>https?:\/\/)[^/\s@]+@/giu, "$<scheme>[redacted]@")
      .replaceAll(
        /(?<prefix>[?&](?:api[_-]?key|access[_-]?token|auth|credential|password|passwd|secret|signature|sig|token)=)[^&#\s]*/giu,
        "$<prefix>[redacted]",
      );
  }
};

export const sensitiveUrlValues = function sensitiveUrlValues(value) {
  try {
    const url = new URL(String(value || ""));
    const values = [url.username, url.password];

    for (const [key, queryValue] of url.searchParams.entries()) {
      if (isSensitiveQueryKey(key)) {
        values.push(queryValue);
      }
    }

    if (url.hash) {
      values.push(url.hash.slice(1));
    }

    return values.filter(Boolean);
  } catch {
    return [];
  }
};

export const redact = function redact(text, sensitiveValues = []) {
  let output = String(text || "");

  for (const value of sensitiveValues.filter(Boolean)) {
    output = output.replaceAll(String(value), "[redacted]");
    output = output.replaceAll(
      encodeURIComponent(String(value)),
      "%5Bredacted%5D",
    );
  }

  return output
    .replaceAll(/https?:\/\/[^\s"'<>]+/giu, (url) => sanitizeDisplayUrl(url))
    .replaceAll(/(?<scheme>https?:\/\/)[^/\s@]+@/giu, "$<scheme>[redacted]@")
    .replaceAll(
      /(?<prefix>[?&](?:api[_-]?key|access[_-]?token|auth|credential|password|passwd|secret|signature|sig|token)=)[^&#\s]*/giu,
      "$<prefix>[redacted]",
    )
    .replaceAll(/sk-[A-Za-z0-9_-]{8,}/gu, "[redacted-token]")
    .replaceAll(/[A-Za-z0-9+/=._-]{48,}/gu, "[redacted-long-token]");
};

const choiceContent = function choiceContent(payload) {
  return payload?.choices?.[0]?.message?.content;
};

export const sanitizePayload = function sanitizePayload(payload, sensitiveValues) {
  if (!payload || Object.getPrototypeOf(payload) !== Object.prototype) {
    return null;
  }

  if (payload.error && [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(payload.error))) {
    return {
      error: {
        type: redact(payload.error.type, sensitiveValues),
        code: redact(payload.error.code, sensitiveValues),
        message: redact(payload.error.message, sensitiveValues),
      },
    };
  }

  return {
    object: isPrimitiveString(payload.object) ? payload.object : null,
    model_count: Array.isArray(payload.data) ? payload.data.length : null,
    choices_count: Array.isArray(payload.choices)
      ? payload.choices.length
      : null,
    assistant_content_present:
      isPrimitiveString(choiceContent(payload)),
  };
};

export const assistantContent = function assistantContent(payload) {
  const content = choiceContent(payload);

  return isPrimitiveString(content) ? content : "";
};
