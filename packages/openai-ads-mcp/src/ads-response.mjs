const readerChunks = (reader) => ({
  [Symbol.asyncIterator]: () => ({ next: () => reader.read() }),
});

const readBody = async (response, reader, maxBytes, tooLarge) => {
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await reader?.cancel();
    throw tooLarge();
  }

  if (!reader) {
    return "";
  }

  const chunks = [];
  let length = 0;

  for await (const chunk of readerChunks(reader)) {
    length += chunk.length;

    if (length > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks, length).toString("utf-8");
};

const readPayload = async (response, { ErrorType, maxResponseBytes, readOnly }) => {
  const reader = response.body?.getReader();
  const context = { status: response.status, uncertain: !readOnly };

  const tooLarge = () =>
    new ErrorType(
      "response_too_large",
      "Ads API response exceeded the configured limit. Reduce the query or page size.",
      context,
    );

  try {
    const raw = await readBody(response, reader, maxResponseBytes, tooLarge);

    return raw ? JSON.parse(raw) : {};
  } catch (error) {
    if (error instanceof ErrorType) {
      throw error;
    }

    throw new ErrorType(
      "invalid_response",
      "Ads API did not return a complete JSON response.",
      context,
    );
  }
};

export const createResponseDecoder =
  ({ ErrorType, maxResponseBytes, redact }) =>
  async (response, { readOnly, sensitiveResponse }) => {
    const payload = await readPayload(response, { ErrorType, maxResponseBytes, readOnly });
    const { status, ok } = response;

    if (!ok) {
      const details = sensitiveResponse ? undefined : redact(payload);

      throw new ErrorType("upstream_error", `Ads API returned HTTP ${status}.`, {
        status,
        uncertain: !readOnly && status >= 500,
        details,
      });
    }

    if (Object(payload) !== payload || Array.isArray(payload)) {
      throw new ErrorType("invalid_response", "Ads API returned an unexpected response shape.", {
        status,
        uncertain: !readOnly,
      });
    }

    return { data: payload, status };
  };
