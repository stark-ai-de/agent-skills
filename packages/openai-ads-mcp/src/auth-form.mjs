import { MAX_FORM_BYTES, uniqueParameters } from "./auth-parameters.mjs";
import { oauthError } from "./auth-http.mjs";

const formHeadersError = function formHeadersError(request) {
  if (
    request.headers.get("content-type")?.split(";")[0].toLowerCase() !==
    "application/x-www-form-urlencoded"
  ) {
    return oauthError("invalid_request", "Use a URL-encoded form body.", 415);
  }

  if (
    request.headers.has("content-encoding") &&
    request.headers.get("content-encoding") !== "identity"
  ) {
    return oauthError("invalid_request", "Encoded form bodies are not supported.", 415);
  }

  if (Number(request.headers.get("content-length")) > MAX_FORM_BYTES) {
    return oauthError("invalid_request", "The form body is too large.", 413);
  }

  return null;
};

const readLimitedBody = async function readLimitedBody(body) {
  if (!body) {
    return Buffer.alloc(0);
  }

  const chunks = [];
  let bytes = 0;
  let overflow = false;

  for await (const chunk of body) {
    bytes += chunk.length;

    if (bytes > MAX_FORM_BYTES) {
      overflow = true;
      break;
    }

    chunks.push(chunk);
  }

  return overflow ? null : Buffer.concat(chunks);
};

export const readForm = async function readForm(request) {
  const headerError = formHeadersError(request);

  if (headerError) {
    return { response: headerError };
  }

  try {
    const body = await readLimitedBody(request.body);

    if (!body) {
      return { response: oauthError("invalid_request", "The form body is too large.", 413) };
    }

    return { parameters: uniqueParameters(new URLSearchParams(body.toString("utf-8"))) };
  } catch {
    return { response: oauthError("invalid_request", "The form body is invalid.") };
  }
};
