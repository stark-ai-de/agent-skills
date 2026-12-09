import Ajv2020 from "ajv/dist/2020.js";
import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";

const isString = new Ajv2020().compile({ type: "string" });

const summarizeArm = function summarizeArm(arm, selected) {
  const rows = selected.filter((row) => row.arm === arm);

  const costKnown =
    rows.length > 0 &&
    rows.every(
      (row) => Number.isFinite(row.metrics?.modelCostUsd) && row.metrics.modelCostUsd >= 0,
    );

  return {
    cases: rows.length,
    truePositives: rows.reduce((sum, row) => sum + row.truePositives, 0),
    falsePositives: rows.reduce((sum, row) => sum + row.falsePositives, 0),
    effort: rows.reduce((sum, row) => sum + row.reviewedCandidates, 0),
    modelCostUsd: costKnown ? rows.reduce((sum, row) => sum + row.metrics.modelCostUsd, 0) : null,
  };
};

const matchedProtocol = function matchedProtocol(testCase, selected) {
  const group = selected.filter((row) => row.caseId === testCase.id);

  const hostCandidateDigest = () =>
    group.find((entry) => entry.arm === "host").provenance.candidateDigest;

  return (
    group.length === 3 &&
    group.every(
      (row) =>
        isString(row.provenance.protocolDigest) &&
        row.provenance.protocolDigest === group[0].provenance.protocolDigest &&
        row.provenance.model === group[0].provenance.model,
    ) &&
    group
      .filter((row) => row.arm !== "ordinary")
      .every(
        (row) =>
          row.provenance.candidateDigest &&
          row.provenance.candidateDigest === hostCandidateDigest(),
      )
  );
};

const completeRanking = function completeRanking(row) {
  return (
    row.ranking?.model === MODEL &&
    row.ranking.status === "ranked" &&
    row.ranking.snapshotDigest === row.snapshotDigest &&
    row.ranking.usage?.costComplete === true &&
    Number.isInteger(row.ranking.usage.attempts) &&
    row.ranking.usage.attempts > 0
  );
};

const demonstratesBenefit = function demonstratesBenefit(arms, preserves) {
  const quality =
    arms.jev.truePositives > arms.host.truePositives && arms.jev.effort <= arms.host.effort * 1.25;

  const economy =
    preserves &&
    arms.host.modelCostUsd > 0 &&
    arms.jev.modelCostUsd !== null &&
    arms.jev.modelCostUsd <= arms.host.modelCostUsd * 0.75;

  const noExtraFalse = arms.jev.falsePositives <= arms.host.falsePositives;

  return noExtraFalse && (quality || economy);
};

const decision = function decision(complete, arms, preserves) {
  if (!complete) {
    return "inconclusive";
  }

  if (arms.host.modelCostUsd === null || arms.jev.modelCostUsd === null) {
    return "inconclusive-cost";
  }

  return demonstratesBenefit(arms, preserves) ? "advance-candidate" : "no-demonstrated-benefit";
};

export const summarizeCaptures = function summarizeCaptures(split, { cases, rows, requestBudget }) {
  const splitCases = cases.cases.filter((entry) => entry.split === split);
  const selected = rows.filter((row) => row.split === split);

  const arms = Object.fromEntries(
    ["ordinary", "host", "jev"].map((arm) => [arm, summarizeArm(arm, selected)]),
  );

  const protocolMatched = splitCases.every((testCase) => matchedProtocol(testCase, selected));

  const rankingsComplete = selected.filter((row) => row.arm === "jev").every(completeRanking);

  const complete =
    requestBudget.withinBudget &&
    protocolMatched &&
    rankingsComplete &&
    selected.length === splitCases.length * 3 &&
    selected.every(
      (row) =>
        row.provenance.kind === "live" &&
        row.provenance.independentlyGraded === true &&
        row.provenance.matchedProtocol === true,
    );

  const preserves = selected
    .filter((row) => row.arm === "host")
    .every((host) => {
      const jev = selected.find((row) => row.caseId === host.caseId && row.arm === "jev");

      return jev && host.confirmedKeys.every((key) => jev.confirmedKeys.includes(key));
    });

  return {
    split,
    arms,
    decision: decision(complete, arms, preserves),
    effortMetric:
      "number of deeply investigated candidates (predeclared); wall time and tokens also reported per capture",
  };
};
