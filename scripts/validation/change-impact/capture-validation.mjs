import Ajv2020 from "ajv/dist/2020.js";
import { digest } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import { requireValue } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/input-contract.mjs";

const isString = new Ajv2020().compile({ type: "string" });

const validateIdentity = function validateIdentity(capture, testCase, packet) {
  requireValue(
    capture.schemaVersion === 1 &&
      capture.caseId === testCase.id &&
      ["ordinary", "host", "jev"].includes(capture.arm),
    "Invalid capture identity",
  );
  requireValue(
    capture.caseDigest === digest(testCase) && capture.snapshotDigest === packet.snapshot.digest,
    "Capture uses different fixture or snapshot",
  );
};

const validateProvenance = function validateProvenance(capture) {
  requireValue(
    capture.provenance?.kind === "live" || capture.provenance?.kind === "mock",
    "Capture must identify live or mock provenance",
  );
  requireValue(
    isString(capture.provenance?.runner) && isString(capture.provenance?.model),
    "Capture needs runner and model identity",
  );
};

const validateFindings = function validateFindings(capture, testCase) {
  requireValue(
    Number.isInteger(capture.reviewedCandidates) &&
      capture.reviewedCandidates >= 0 &&
      capture.reviewedCandidates <= 10,
    "Invalid investigation count",
  );
  requireValue(
    Array.isArray(capture.findings) && capture.findings.length <= 10,
    "Invalid findings",
  );
  requireValue(
    Array.isArray(capture.investigatedPaths) &&
      new Set(capture.investigatedPaths).size === capture.investigatedPaths.length &&
      capture.investigatedPaths.length === capture.reviewedCandidates &&
      capture.investigatedPaths.every((file) => Object.hasOwn(testCase.afterFiles, file)),
    "Investigated paths must match the investigation count and current source",
  );
  requireValue(
    capture.findings.every((finding) => capture.investigatedPaths.includes(finding.path)),
    "Findings require an investigated artifact",
  );
};

const validateMetrics = function validateMetrics(capture) {
  requireValue(
    Number.isFinite(capture.metrics?.elapsedMs) && capture.metrics.elapsedMs >= 0,
    "Capture needs measured elapsed time",
  );

  for (const field of ["modelCostUsd", "inputTokens", "outputTokens"]) {
    requireValue(
      capture.metrics[field] === null ||
        (Number.isFinite(capture.metrics[field]) && capture.metrics[field] >= 0),
      "Unknown costs/tokens must be explicitly null",
    );
  }
};

export const validateCapture = function validateCapture(capture, testCase, packet) {
  validateIdentity(capture, testCase, packet);
  validateProvenance(capture);
  validateFindings(capture, testCase);
  validateMetrics(capture);
};
