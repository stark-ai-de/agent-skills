import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";
import assert from "node:assert/strict";
import { buildRequests, probe, rank, validateRanking } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/rank.mjs";

const checkHistorical = (check, packet, valid) =>
  check(
    "ranking validation accepts exact results and historic optional output usage",
    () => {
      assert.equal(validateRanking(packet, valid), valid);
      const historical = structuredClone(valid);
      delete historical.usage.outputTokens;
      assert.equal(validateRanking(packet, historical), historical);
    },
  );

const checkIncomplete = (check, packet, successfulTransport) =>
  check(
    "unsafe provider token counts fail without corrupting usage accounting",
    async () => {
      const result = await rank(packet, {
        apiKey: "fixture-only",
        transport: async (_url, { body }) => {
          const response = await successfulTransport(_url, { body }).then((reply) => reply.json());
          response.usage.input_tokens = Number.MAX_SAFE_INTEGER + 1;

          return Response.json(response);
        },
      });

      assert.equal(result.status, "incomplete");
      assert.equal(result.usage.inputTokens, 0);
      assert.equal(result.usage.costComplete, false);
      assert.equal(validateRanking(packet, result), result);
    },
  );

const checkTampering = (check, packet, valid) =>
  check(
    "ranking validation rejects false identity, duplicate pairs and invented judgments",
    () => {
      for (const mutate of [
        (value) => {
          value.model = "another-model";
        },
        (value) => {
          value.packetDigest = "another-packet";
        },
        (value) => {
          value.snapshotDigest = "another-snapshot";
        },
        (value) => {
          value.records[0].candidateId = "unknown";
        },
        (value) => {
          value.records[0].contractId = "unknown";
        },
        (value) => {
          value.records[1] = structuredClone(value.records[0]);
        },
        (value) => {
          value.records[0].probabilities.old_assumption = Infinity;
        },
        (value) => {
          value.records[0].confidence = Number.NaN;
        },
        (value) => {
          value.records[0].priority = Infinity;
        },
        (value) => {
          value.records[0].priority = 0.99;
        },
        (value) => {
          value.records[0].relation = "old_assumption";
        },
      ]) {
        const altered = structuredClone(valid);
        mutate(altered);
        assert.throws(() => validateRanking(packet, altered));
      }
    },
  );

const checkAccounting = (check, packet, valid) =>
  check(
    "ranking validation rejects false success, inconsistent coverage and accounting",
    () => {
      const invalidChanges = [
        { coverage: { ...valid.coverage, plannedPairs: valid.coverage.plannedPairs + 1 } },
        { coverage: { ...valid.coverage, evaluatedPairs: valid.coverage.evaluatedPairs - 1 } },
        { coverage: { ...valid.coverage, pendingPairs: 1 } },
        { status: "incomplete" },
        { errors: [...valid.errors, { reason: "snapshot-changed" }] },
        { errors: [...valid.errors, { reason: "fabricated" }], status: "incomplete" },
        { usage: { ...valid.usage, attempts: 0 } },
        { usage: { ...valid.usage, attempts: 101 } },
        { usage: { ...valid.usage, inputTokens: 0.5 } },
        { usage: { ...valid.usage, outputTokens: -1 } },
        { usage: { ...valid.usage, costComplete: "true" } },
        { usage: { ...valid.usage, estimatedCostUsd: 1 } },
        { usage: { ...valid.usage, elapsedMs: -1 } },
      ];

      for (const change of invalidChanges) {
        const altered = structuredClone({ ...valid, ...change });

        assert.throws(() => validateRanking(packet, altered));
      }

      const partial = structuredClone(valid);
      partial.records.pop();
      partial.coverage.evaluatedPairs -= 1;
      partial.coverage.pendingPairs += 1;
      partial.status = "incomplete";
      assert.equal(validateRanking(packet, partial), partial);
    },
  );

const checkProbe = (check, fixture, successfulTransport) =>
  check(
    "synthetic provider probe shares validation and never includes repository excerpts",
    async () => {
      let calls = 0;

      const result = await probe({
        apiKey: "fixture-only",
        transport: async (url, requestOptions) => {
          calls += 1;
          const body = JSON.parse(requestOptions.body);
          assert.equal(Object.keys(body.questions).length, 1);
          assert.ok(!requestOptions.body.includes(fixture.root));
          assert.ok(!requestOptions.body.includes("export const"));
          assert.equal(requestOptions.redirect, "error");

          return successfulTransport(url, requestOptions);
        },
      });

      assert.equal(calls, 1);
      assert.equal(result.status, "ready");
      assert.equal(result.model, MODEL);
      assert.equal(result.usage.inputTokens, 100);
      assert.ok(!JSON.stringify(result).includes("fixture-only"));
      const missing = await probe({ apiKey: "", transport: () => assert.fail("missing key") });
      assert.equal(missing.status, "incomplete");
      assert.equal(missing.usage.attempts, 0);

      const malformed = await probe({
        apiKey: "fixture-only",
        transport: async () => new Response("secret upstream text"),
      });

      assert.equal(malformed.status, "incomplete");
      assert.ok(!JSON.stringify(malformed).includes("secret upstream text"));
    },
  );

export const checkRankingEvidence = async (check, fixture, successfulTransport) => {
  const { packet } = fixture;
  const valid = await rank(packet, { apiKey: "fixture-only", transport: successfulTransport });

  await checkHistorical(check, packet, valid);
  await checkIncomplete(check, packet, successfulTransport);
  await checkTampering(check, packet, valid);
  await checkAccounting(check, packet, valid);
  await checkProbe(check, fixture, successfulTransport);
  assert.ok(buildRequests(packet).length > 0);
};
