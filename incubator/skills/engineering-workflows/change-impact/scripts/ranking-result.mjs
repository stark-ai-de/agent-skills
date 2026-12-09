import { requireValue } from "./input-contract.mjs";
import { isNonnegativeInteger } from "./response-body.mjs";

const validTokenCounts = ({ inputTokens, outputTokens }) =>
  isNonnegativeInteger(inputTokens) &&
  (outputTokens === undefined || isNonnegativeInteger(outputTokens));

const validCost = ({ estimatedCostUsd, inputTokens }) =>
  Number.isFinite(estimatedCostUsd) &&
  estimatedCostUsd >= 0 &&
  Math.abs(estimatedCostUsd - (inputTokens * 0.042) / 1_000_000) < 1e-12;

const validAttempts = ({ attempts, inputTokens, outputTokens }, evaluated) =>
  isNonnegativeInteger(attempts) &&
  attempts <= 100 &&
  (attempts > 0 || (evaluated === 0 && inputTokens === 0 && (outputTokens ?? 0) === 0));

export const validateRankingUsage = (usage, evaluated) => {
  requireValue(
    usage &&
      [true, false].includes(usage.costComplete) &&
      validTokenCounts(usage) &&
      isNonnegativeInteger(usage.elapsedMs) &&
      validCost(usage) &&
      validAttempts(usage, evaluated),
    "Invalid ranking usage",
  );
};

export const finalizeRanking = (result, started) => {
  result.records.sort(
    (a, b) =>
      b.priority - a.priority ||
      a.candidateId.localeCompare(b.candidateId) ||
      a.contractId.localeCompare(b.contractId),
  );
  result.coverage.evaluatedPairs = result.records.length;
  result.coverage.pendingPairs -= result.records.length;
  result.usage.estimatedCostUsd = (result.usage.inputTokens * 0.042) / 1_000_000;
  result.usage.elapsedMs = Math.round(performance.now() - started);

  if (result.coverage.pendingPairs === 0 && result.errors.length === 0) {
    result.status = "ranked";
  }

  return result;
};
