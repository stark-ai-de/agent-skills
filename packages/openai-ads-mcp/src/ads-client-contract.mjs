import { identityPattern } from "./ads-readback.mjs";
import { requestIssue } from "./ads-request-validation.mjs";
import { OPERATION_BY_NAME } from "./operations.mjs";

const isString = (value) => Object(value) !== value && String(value) === value;

export const validateClientOptions = (
  { apiKey, expectedAccountId, timeoutMs, maxResponseBytes },
  ErrorType,
) => {
  if (!isString(apiKey) || !apiKey.trim() || /[\r\n]/u.test(apiKey)) {
    throw new ErrorType("invalid_credentials", "A valid Advertiser API key is required.");
  }

  if (expectedAccountId !== undefined && !identityPattern.test(expectedAccountId)) {
    throw new ErrorType("invalid_account", "Invalid expected Ads account ID.");
  }

  const limits = [
    [timeoutMs, 120_000],
    [maxResponseBytes, 16 * 1024 * 1024],
  ];

  if (!limits.every(([value, max]) => Number.isSafeInteger(value) && value >= 1 && value <= max)) {
    throw new Error("Invalid Ads client limits.");
  }
};

const nonemptyString = (value) => isString(value) && value.length > 0;

export const validateAccount = (data, expectedAccountId, ErrorType) => {
  const { id, currency_code: currency, timezone } = data;

  if (!identityPattern.test(id ?? "") || !nonemptyString(currency) || !nonemptyString(timezone)) {
    throw new ErrorType(
      "invalid_account_response",
      "Ads account response must include id, currency_code and timezone.",
    );
  }

  if (expectedAccountId !== undefined && id !== expectedAccountId) {
    throw new ErrorType(
      "account_mismatch",
      "The Ads key belongs to a different account; resource calls were blocked.",
    );
  }
};

const callable = (value) => {
  try {
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};

const verifyOperationAccount = (operation, args, expectedAccountId, ErrorType) => {
  if (
    operation.name !== "ads_get_account" &&
    (!expectedAccountId || args.expected_account_id !== expectedAccountId)
  ) {
    throw new ErrorType(
      "account_mismatch",
      "expected_account_id must match the connected account; account switching is unavailable.",
    );
  }
};

const operationArguments = (operation, input, ErrorType) => {
  const parsed = operation.schema.safeParse(input);

  if (!parsed.success) {
    throw new ErrorType(
      "invalid_arguments",
      "Arguments do not match the tool's documented schema.",
      {
        details: {
          issues: parsed.error.issues.map(({ path, code }) => ({ path: path.join("."), code })),
        },
      },
    );
  }

  return parsed.data;
};

export const validateOperationCall = (
  operationOrName,
  input,
  credentialSink,
  { expectedAccountId, ErrorType },
) => {
  const operation = isString(operationOrName)
    ? OPERATION_BY_NAME.get(operationOrName)
    : operationOrName;

  if (!operation || OPERATION_BY_NAME.get(operation.name) !== operation) {
    throw new ErrorType("unknown_operation", "Unsupported Ads operation.");
  }

  const args = operationArguments(operation, input, ErrorType);

  verifyOperationAccount(operation, args, expectedAccountId, ErrorType);

  if (operation.credential && !callable(credentialSink)) {
    throw new ErrorType(
      "credential_destination_required",
      "Configure a secure credential destination before creating or rotating credentials.",
    );
  }

  const issue = requestIssue(operation, args);

  if (issue) {
    throw new ErrorType("invalid_arguments", issue);
  }

  return { operation, args };
};
