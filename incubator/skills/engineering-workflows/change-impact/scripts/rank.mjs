import { cancelBody, readResponseWithUsage, retryDelay } from "./response-body.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { requestBody } from "./request-body.mjs";
import { digest, sensitive, verifyPacket } from "./collect.mjs";
import { integer, isNonnegativeInteger, requireValue } from "./input-contract.mjs";

export const MODEL = "jev-1.13.0";
const ENDPOINT = "https://api.typesafe.ai/v1/systemone";

const RELATIONS = {
  old_assumption:
    "The excerpt asserts or relies on the old behavior for the feature described by this contract.",
  compatible:
    "The excerpt describes this feature and is consistent with the new behavior, including a clearly historical description of its old behavior.",
  unrelated: "The excerpt concerns another feature or says nothing about this contract.",
  uncertain:
    "The excerpt does not provide enough context to decide whether it relies on the old behavior.",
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

const validateJudgment = function validateJudgment(relation, probabilities, confidence) {
  requireValue(Object.hasOwn(RELATIONS, relation), "Invalid provider answer");
  requireValue(
    probabilities &&
      !Array.isArray(probabilities) &&
      Object.keys(probabilities).toSorted().join(",") ===
        Object.keys(RELATIONS).toSorted().join(","),
    "Invalid probability options",
  );
  const values = Object.values(probabilities);
  // Jev rounds probabilities to two decimals. Permit up to 0.005 rounding error per option.
  requireValue(
    values.every((p) => Number.isFinite(p) && p >= 0 && p <= 1) &&
      Math.abs(values.reduce((a, b) => a + b, 0) - 1) <= values.length * 0.005 + 1e-10,
    "Invalid probability distribution",
  );
  requireValue(
    Number.isFinite(confidence) && confidence >= 0 && confidence <= 1,
    "Invalid provider confidence",
  );
  requireValue(
    probabilities[relation] >= Math.max(...values) - 0.0001,
    "Choice disagrees with distribution",
  );
};

/** Validate a stored ranking against its packet; callers separately verify freshness. */
export const validateRanking = function validateRanking(packet, result) {
  requireValue(
    result?.schemaVersion === 1 &&
      result.model === MODEL &&
      result.packetDigest === digest(packet) &&
      result.snapshotDigest === packet.snapshot.digest &&
      ["ranked", "incomplete"].includes(result.status) &&
      Array.isArray(result.records) &&
      Array.isArray(result.errors),
    "Invalid ranking envelope or packet identity",
  );
  const candidates = new Set(packet.candidates.map((candidate) => candidate.id));
  const contracts = new Set(packet.contracts.map((contract) => contract.id));
  const seen = new Set();

  for (const record of result.records) {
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

  const planned = packet.candidates.length * packet.contracts.length;
  const { coverage } = result;
  requireValue(
    coverage &&
      coverage.plannedPairs === planned &&
      coverage.evaluatedPairs === seen.size &&
      coverage.pendingPairs === planned - seen.size,
    "Invalid ranking coverage",
  );

  for (const error of result.errors) {
    requireValue(
      error &&
        RANKING_ERROR_REASONS.has(error.reason) &&
        (error.status === undefined ||
          (Number.isInteger(error.status) && error.status >= 400 && error.status <= 599)),
      "Invalid ranking error",
    );
  }

  requireValue(
    (result.status === "ranked") === (coverage.pendingPairs === 0 && result.errors.length === 0),
    "Ranking status disagrees with coverage or errors",
  );
  const { usage } = result;
  requireValue(
    usage &&
      [true, false].includes(usage.costComplete) &&
      isNonnegativeInteger(usage.attempts) &&
      usage.attempts <= 100 &&
      isNonnegativeInteger(usage.inputTokens) &&
      (usage.outputTokens === undefined || isNonnegativeInteger(usage.outputTokens)) &&
      isNonnegativeInteger(usage.elapsedMs) &&
      Number.isFinite(usage.estimatedCostUsd) &&
      usage.estimatedCostUsd >= 0 &&
      Math.abs(usage.estimatedCostUsd - (usage.inputTokens * 0.042) / 1_000_000) < 1e-12 &&
      (usage.attempts > 0 ||
        (seen.size === 0 && usage.inputTokens === 0 && (usage.outputTokens ?? 0) === 0)),
    "Invalid ranking usage",
  );

  return result;
};

export const buildRequests = function buildRequests(packet) {
  const requests = [];
  let items = [];

  for (const candidate of packet.candidates) {
    for (const contract of packet.contracts) {
      const item = { key: `q${requests.length}_${items.length}`, candidate, contract };

      if (
        items.length &&
        Buffer.byteLength(JSON.stringify(requestBody([...items, item], MODEL, RELATIONS))) > 24_000
      ) {
        requests.push({ items, body: requestBody(items, MODEL, RELATIONS) });
        items = [];
        item.key = `q${requests.length}_0`;
      }

      requireValue(
        Buffer.byteLength(JSON.stringify(requestBody([item], MODEL, RELATIONS))) <= 24_000,
        "A contract/excerpt pair exceeds the request budget",
      );
      items.push(item);
    }
  }

  if (items.length) {
    requests.push({ items, body: requestBody(items, MODEL, RELATIONS) });
  }

  return requests;
};

export const validateResponse = function validateResponse(value, request) {
  requireValue(
    value?.model === MODEL && value.answers && typeof value.answers === "object",
    "Invalid provider envelope",
  );
  requireValue(
    Object.keys(value.answers).length === request.items.length,
    "Unexpected answer count",
  );

  const records = request.items.map(({ key, candidate, contract }) => {
    const answer = value.answers[key];
    requireValue(answer?.type === "choice", "Invalid provider answer");
    const { probabilities } = answer;
    validateJudgment(answer.choice, probabilities, answer.confidence);

    return {
      candidateId: candidate.id,
      contractId: contract.id,
      relation: answer.choice,
      probabilities,
      confidence: answer.confidence,
      priority: probabilities.old_assumption + 0.5 * probabilities.uncertain,
    };
  });

  const tokens = value.usage?.input_tokens;
  requireValue(isNonnegativeInteger(tokens), "Missing provider input usage");
  requireValue(isNonnegativeInteger(value.usage.output_tokens), "Missing provider output usage");

  return { records, tokens, outputTokens: value.usage.output_tokens };
};

const handleRankingResponse = async function handleRankingResponse(
  response,
  request,
  result,
  { retry, maxRequests, sleep },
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

const executeRanking = async function executeRanking(packet, options = {}) {
  const maxRequests = integer(options.maxRequests, 16, 100);
  const timeoutMs = integer(options.timeoutMs, 15_000, 60_000);
  const requests = buildRequests(packet);
  const apiKey = options.apiKey ?? process.env.TYPESAFE_API_KEY;

  const result = {
    schemaVersion: 1,
    packetDigest: digest(packet),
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

  if (typeof apiKey !== "string" || !apiKey.trim() || /[\r\n]/u.test(apiKey)) {
    result.errors.push({ reason: "missing-or-invalid-key" });

    return result;
  }

  const transport = options.transport ?? globalThis.fetch;
  const sleep = options.sleep ?? delay;
  const started = performance.now();

  for (const request of requests) {
    if (sensitive(JSON.stringify(request.body))) {
      result.errors.push({ reason: "sensitive-payload" });
      break;
    }

    let succeeded = false;

    for (let retry = 0; retry < 3 && result.usage.attempts < maxRequests; retry += 1) {
      result.usage.attempts += 1;

      try {
        const response = await transport(ENDPOINT, {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey.trim()}` },
          body: JSON.stringify(request.body),
          signal: AbortSignal.timeout(timeoutMs),
        });

        const outcome = await handleRankingResponse(response, request, result, {
          retry,
          maxRequests,
          sleep,
        });

        if (outcome === "retry") {
          continue;
        }

        succeeded = outcome === "succeeded";
        break;
      } catch {
        // Never echo provider bodies, authorization headers or exception messages.
        result.errors.push({ reason: "transport-or-response-error" });
        result.usage.costComplete = false;
        break;
      }
    }

    if (succeeded) {
      continue;
    }

    if (result.usage.attempts >= maxRequests) {
      result.errors.push({ reason: "request-budget" });
    }

    break;
  }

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

export const rank = async function rank(packet, options = {}) {
  verifyPacket(packet);
  const result = await executeRanking(packet, options);

  try {
    verifyPacket(packet);
  } catch {
    result.status = "incomplete";
    result.errors.push({ reason: "snapshot-changed" });
  }

  return result;
};

/** Check the real provider contract with synthetic text; never reads repository content. */
export const probe = async function probe(options = {}) {
  const packet = {
    contracts: [{ id: "probe", before: "The flag is disabled.", after: "The flag is enabled." }],
    candidates: [
      { id: "probe", path: "probe.txt", context: "current", content: "The flag is enabled." },
    ],
    snapshot: { digest: digest("synthetic-connectivity-probe-v1") },
  };

  const result = await executeRanking(packet, {
    ...options,
    maxRequests: options.maxRequests ?? 3,
  });

  return {
    schemaVersion: 1,
    model: result.model,
    status: result.status === "ranked" ? "ready" : "incomplete",
    usage: result.usage,
    errors: result.errors,
  };
};
