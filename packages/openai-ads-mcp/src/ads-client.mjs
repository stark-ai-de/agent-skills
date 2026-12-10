import { validateAccount, validateClientOptions } from "./ads-client-contract.mjs";
import { createReportRangeChecks } from "./ads-report-ranges.mjs";
import { createOperationPreparer } from "./ads-operation-input.mjs";
import { createOperationFinisher } from "./ads-operation-result.mjs";
import { createResponseDecoder } from "./ads-response.mjs";
import { createAdsRequest } from "./ads-transport.mjs";
import { createExecutor } from "./ads-execute.mjs";
import { z } from "zod";

const secretField = /(?:^|_)(?:api_?key|password|secret|token|authorization|cookie)(?:_|$)/u;
const objectValue = z.object({});

export class AdsClientError extends Error {
  constructor(code, message, { status, uncertain = false, details } = {}) {
    super(message);
    this.name = "AdsClientError";
    this.code = code;
    this.status = status;
    this.uncertain = uncertain;
    this.details = details;
  }
}

const sanitizeString = function sanitizeString(value, secrets) {
  let output = value;

  for (const secret of secrets) {
    if (secret) {
      output = output.replaceAll(secret, "[REDACTED]");
    }
  }

  output = output.replaceAll(
    /\b(?<prefix>[Bb][Ee][Aa][Rr][Ee][Rr]\s+)[A-Za-z0-9._~+/-]+=*/gu,
    "$<prefix>[REDACTED]",
  );
  // Start at the authority delimiter, not an unbounded scheme prefix. Each
  // slash-delimited segment is scanned at most once even for large plain text.
  // This also covers protocol-relative URLs and an empty username.

  return output.replaceAll(/(?<prefix>\/\/[^/@\s:]*:)[^/@\s]*@/gu, "$<prefix>[REDACTED]@");
};

const isSecretField = (name) =>
  secretField.test(
    name
      .replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, "$<lower>_$<upper>")
      .replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase()),
  );

// Validate the container without replacing it: schema output strips unknown keys.
const isRecord = (value) =>
  Boolean(value) && Object(value) === value && objectValue.safeParse(value).success;

export const sanitize = (value, secrets = [], depth = 0) => {
  if (depth > 40) {
    return "[depth limit]";
  }

  if (Object(value) !== value && String(value) === value) {
    return sanitizeString(value, secrets);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, secrets, depth + 1));
  }

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        sanitizeString(name, secrets),
        isSecretField(name) ? "[REDACTED]" : sanitize(item, secrets, depth + 1),
      ]),
    );
  }

  return value;
};

const { checkReportRange, conversionRange } = createReportRangeChecks(
  (message) => new AdsClientError("invalid_arguments", message),
);

export const createAdsClient = ({
  apiKey,
  expectedAccountId,
  fetchImpl = fetch,
  timeoutMs = 30_000,
  maxResponseBytes = 8 * 1024 * 1024,
} = {}) => {
  validateClientOptions({ apiKey, expectedAccountId, timeoutMs, maxResponseBytes }, AdsClientError);

  const decodeResponse = createResponseDecoder({
    ErrorType: AdsClientError,
    maxResponseBytes,
    redact: (payload) => sanitize(payload, [apiKey]),
  });

  const request = createAdsRequest({
    ErrorType: AdsClientError,
    apiKey,
    decodeResponse,
    fetchImpl,
    timeoutMs,
  });

  const prepareOperation = createOperationPreparer({
    ErrorType: AdsClientError,
    checkReportRange,
    conversionRange,
    request,
  });

  const finishOperation = createOperationFinisher({
    ErrorType: AdsClientError,
    request,
    redact: (data) => sanitize(data, [apiKey]),
  });

  const getAccount = async function getAccount() {
    const { data } = await request("GET", "/ad_account");
    validateAccount(data, expectedAccountId, AdsClientError);

    return sanitize(data, [apiKey]);
  };

  const execute = createExecutor({
    ErrorType: AdsClientError,
    expectedAccountId,
    getAccount,
    prepareOperation,
    request,
    finishOperation,
  });

  return Object.freeze({ getAccount, execute });
};
