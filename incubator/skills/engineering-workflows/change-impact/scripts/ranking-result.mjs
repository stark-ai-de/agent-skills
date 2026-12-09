import { MODEL } from "./request-body.mjs";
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

export const validateRankingRecords = (packet, records, validateJudgment) => {
  const candidates = new Set(packet.candidates.map((candidate) => candidate.id));
  const contracts = new Set(packet.contracts.map((contract) => contract.id));
  const seen = new Set();

  for (const record of records) {
    requireValue(
      record && candidates.has(record.candidateId) && contracts.has(record.contractId),
      "Unknown ranking candidate or contract",
    );
    const key = JSON.stringify([record.candidateId, record.contractId]);
    requireValue(!seen.has(key), "Duplicate ranking pair");
    seen.add(key);
    validateJudgment(record.relation, record.probabilities, record.confidence);
    requireValue(
      Number.isFinite(record.priority) &&
        record.priority ===
          record.probabilities.old_assumption + 0.5 * record.probabilities.uncertain,
      "Invalid ranking priority",
    );
  }

  return seen.size;
};

const RANKING_ERROR_REASONS = new Set([
  "missing-or-invalid-key",
  "sensitive-payload",
  "retry-window-exceeds-budget",
  "provider-busy",
  "provider-error",
  "transport-or-response-error",
  "request-budget",
  "snapshot-changed",
]);

export const validateRankingErrors = (errors) => {
  for (const error of errors) {
    requireValue(
      error &&
        RANKING_ERROR_REASONS.has(error.reason) &&
        (error.status === undefined ||
          (Number.isInteger(error.status) && error.status >= 400 && error.status <= 599)),
      "Invalid ranking error",
    );
  }
};

export const createRankingResult = function createRankingResult(packet, packetDigest) {
  return {
    schemaVersion: 1,
    packetDigest,
    snapshotDigest: packet.snapshot.digest,
    model: MODEL,
    status: "incomplete",
    records: [],
    errors: [],
    coverage: {
      plannedPairs: packet.candidates.length * packet.contracts.length,
      evaluatedPairs: 0,
      pendingPairs: packet.candidates.length * packet.contracts.length,
    },
    usage: {
      attempts: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      costComplete: true,
      elapsedMs: 0,
    },
  };
};
