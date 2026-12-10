import { requireValue } from "./input-contract.mjs";

export const isNonnegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;

export const cancelBody = async function cancelBody(response) {
  try {
    await response.body?.cancel();
  } catch {
    /* Preserve the original failure. */
  }
};

const limit = 1_048_576;

const checkDeclaredLength = async function checkDeclaredLength(response) {
  const declaredLength = response.headers?.get("content-length");

  if (declaredLength && /^\d+$/u.test(declaredLength) && Number(declaredLength) > limit) {
    await cancelBody(response);
    throw new Error("Oversized provider response");
  }
};

const readResponse = async function readResponse(response) {
  await checkDeclaredLength(response);

  requireValue(response.body?.getReader, "Missing provider response stream");
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  let completed = false;

  try {
    const stream = { [Symbol.asyncIterator]: () => ({ next: () => reader.read() }) };

    for await (const value of stream) {
      requireValue(value instanceof Uint8Array, "Invalid provider response stream");
      length += value.byteLength;
      requireValue(length <= limit, "Oversized provider response");
      chunks.push(value);
    }

    completed = true;

    return Buffer.concat(chunks, length).toString("utf-8");
  } finally {
    if (!completed) {
      await cancelBody({ body: reader });
    }

    reader.releaseLock();
  }
};

export const retryDelay = function retryDelay(header, retry) {
  if (header) {
    if (/^\d+(?:\.\d+)?$/u.test(header)) {
      return Number(header) * 1000;
    }

    const deadline = Date.parse(header);

    if (Number.isFinite(deadline)) {
      return Math.max(0, deadline - Date.now());
    }
  }

  return 250 * 2 ** retry;
};

export const readResponseWithUsage = async function readResponseWithUsage(response, usage) {
  const parsed = JSON.parse(await readResponse(response));

  // Preserve known billable usage even when answer validation fails.
  for (const [source, target] of [
    ["input_tokens", "inputTokens"],
    ["output_tokens", "outputTokens"],
  ]) {
    const amount = parsed.usage?.[source];

    if (isNonnegativeInteger(amount)) {
      requireValue(Number.isSafeInteger(usage[target] + amount), "Provider usage overflow");
      usage[target] += amount;
    }
  }

  return parsed;
};

export const handleRankingResponse = async function handleRankingResponse(
  response,
  request,
  result,
  { retry, maxRequests, sleep, validateResponse },
) {
  if ([429, 529].includes(response.status)) {
    result.usage.costComplete = false;
    await cancelBody(response);

    if (retry >= 2 || result.usage.attempts >= maxRequests) {
      result.errors.push({ reason: "provider-busy", status: response.status });

      return "stop";
    }

    const wait = retryDelay(response.headers?.get("retry-after"), retry);

    if (wait > 5000) {
      result.errors.push({ reason: "retry-window-exceeds-budget", status: response.status });

      return "stop";
    }

    await sleep(wait);

    return "retry";
  }

  if (!response.ok) {
    await cancelBody(response);
    result.errors.push({ reason: "provider-error", status: response.status });
    result.usage.costComplete = false;

    return "stop";
  }

  const parsed = await readResponseWithUsage(response, result.usage);
  result.records.push(...validateResponse(parsed, request).records);

  return "succeeded";
};
