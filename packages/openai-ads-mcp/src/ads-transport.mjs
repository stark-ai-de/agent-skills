const API_ORIGIN = "https://api.ads.openai.com";
const MAX_REQUEST_BYTES = 16 * 1024 * 1024;

const queryEntry = (entry) => (Object(entry) === entry ? JSON.stringify(entry) : String(entry));

const addQueryParameter = (params, name, value) => {
  if (value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      params.append(`${name}[]`, queryEntry(entry));
    }
  } else {
    params.set(name, String(value));
  }
};

const requestUrl = (path, query, ErrorType) => {
  // Private callers select paths from the published tool allowlist.
  if (!path.startsWith("/") || path.includes("..") || path.includes("?") || path.includes("#")) {
    throw new ErrorType("invalid_path", "Unsupported Ads API path.");
  }

  const url = new URL(`/v1${path}`, API_ORIGIN);

  for (const [name, value] of Object.entries(query ?? {})) {
    addQueryParameter(url.searchParams, name, value);
  }

  return url;
};

const encodeBody = (body, headers, ErrorType) => {
  if (body === undefined || body instanceof FormData) {
    return body;
  }

  headers["Content-Type"] = "application/json";

  const encoded = JSON.stringify(body);

  if (encoded !== undefined && Buffer.byteLength(encoded) > MAX_REQUEST_BYTES) {
    throw new ErrorType(
      "request_too_large",
      "The serialized Ads API request cannot exceed 16 MiB.",
    );
  }

  return encoded;
};

const requestOptions = (method, options, { apiKey, ErrorType }) => {
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };

  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  return { method, headers, body: encodeBody(options.body, headers, ErrorType), redirect: "error" };
};

const fetchResponse = async (url, init, { fetchImpl, timeoutMs, ErrorType }, readOnly) => {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof ErrorType && error.code === "authorization_changed") {
      throw error;
    }

    throw new ErrorType(
      "transport_error",
      readOnly
        ? "Ads API request failed in transit."
        : "Ads API write outcome is unknown. Inspect resource/job state before any retry.",
      { uncertain: !readOnly },
    );
  }
};

export const createAdsRequest =
  (transport) =>
  async (method, path, options = {}) => {
    const { query, readOnly = method === "GET", sensitiveResponse = false } = options;
    const url = requestUrl(path, query, transport.ErrorType);
    const init = requestOptions(method, options, transport);
    const response = await fetchResponse(url, init, transport, readOnly);

    return transport.decodeResponse(response, { readOnly, sensitiveResponse });
  };
