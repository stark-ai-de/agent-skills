import assert from "node:assert/strict";
import { compareCaptures } from "./evaluate.mjs";
import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";
import { digest } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";

const matchedProvenance = (candidateDigest) => ({
  kind: "live",
  runner: "fixture-only",
  model: "fixture-model",
  protocolDigest: "same-protocol",
  candidateDigest,
  independentlyGraded: true,
  matchedProtocol: true,
});

export const checkMatchedCosts = ({ cases, expected, capture, packet }) => {
  const miniCases = { schemaVersion: 1, cases: [cases.cases[0]] };
  const miniExpected = { schemaVersion: 1, cases: [expected.cases[0]] };

  const matched = ["ordinary", "host", "jev"].map((arm) => ({
    ...capture,
    arm,
    findings: arm === "host" ? capture.findings.slice(0, 1) : capture.findings,
    provenance: matchedProvenance("same-candidates"),
    ranking:
      arm === "jev"
        ? {
            model: MODEL,
            status: "ranked",
            snapshotDigest: packet.snapshot.digest,
            usage: { attempts: 1, costComplete: true },
          }
        : undefined,
  }));

  assert.equal(
    compareCaptures(matched, miniCases, miniExpected, {
      schemaVersion: 1,
      complete: true,
      additionalAttempts: 0,
    }).summaries[0].decision,
    "inconclusive-cost",
  );
  const priced = matched.map((row) => ({ ...row, metrics: { ...row.metrics, modelCostUsd: 1 } }));
  assert.equal(
    compareCaptures(priced, miniCases, miniExpected, {
      schemaVersion: 1,
      complete: true,
      additionalAttempts: 0,
    }).summaries[0].decision,
    "advance-candidate",
  );
  priced[2].provenance = { ...priced[2].provenance, candidateDigest: "different-candidates" };
  assert.equal(
    compareCaptures(priced, miniCases, miniExpected, {
      schemaVersion: 1,
      complete: true,
      additionalAttempts: 0,
    }).summaries[0].decision,
    "inconclusive",
  );
};

export const checkSharedBudget = ({ cases, expected, capture, fixtures }) => {
  const subset = { schemaVersion: 1, cases: [cases.cases[0], cases.cases[8]] };
  const keys = { schemaVersion: 1, cases: [expected.cases[0], expected.cases[8]] };

  const captures = subset.cases.flatMap((testCase) => {
    const source = fixtures.get(testCase.id).packet;
    const { findings } = keys.cases.find((entry) => entry.id === testCase.id);
    const investigatedPaths = findings.map((finding) => finding.path);

    return ["ordinary", "host", "jev"].map((arm) => ({
      ...capture,
      caseId: testCase.id,
      caseDigest: digest(testCase),
      snapshotDigest: source.snapshot.digest,
      arm,
      findings: arm === "host" ? [] : findings,
      investigatedPaths: [...investigatedPaths],
      reviewedCandidates: findings.length,
      metrics: { ...capture.metrics, modelCostUsd: 1 },
      provenance: matchedProvenance(digest(source.candidates)),
      ranking:
        arm === "jev"
          ? {
              model: MODEL,
              status: "ranked",
              snapshotDigest: source.snapshot.digest,
              usage: { attempts: 50, costComplete: true },
            }
          : undefined,
    }));
  });

  const atLimit = compareCaptures(captures, subset, keys, {
    schemaVersion: 1,
    complete: true,
    additionalAttempts: 0,
  });

  assert.equal(atLimit.requestBudget.totalAttempts, 100);
  assert.ok(atLimit.summaries.every((summary) => summary.decision === "advance-candidate"));

  const exceeded = compareCaptures(captures, subset, keys, {
    schemaVersion: 1,
    complete: true,
    additionalAttempts: 1,
  });

  assert.equal(exceeded.requestBudget.totalAttempts, 101);
  assert.ok(exceeded.summaries.every((summary) => summary.decision === "inconclusive"));
  assert.ok(
    compareCaptures(captures, subset, keys).summaries.every(
      (summary) => summary.decision === "inconclusive",
    ),
  );
};
