import { isString } from "./input-shape.mjs";
import { hash } from "./content-identity.mjs";
import { inside, object, requireThat, string } from "./knowledge-input.mjs";
import { readPrivate } from "./state.mjs";

export const validateReferences = function validateReferences(references) {
  requireThat(Array.isArray(references), "intent", "Expected direct source references.");

  for (const ref of references) {
    object(ref, ["target", "key", "outcome", "reason"], ["target", "outcome"]);
    string(ref.target);
    requireThat(
      ["verified", "pending", "missing", "excluded"].includes(ref.outcome),
      "coverage",
      "Invalid reference outcome.",
    );

    if (ref.outcome === "verified") {
      requireThat(
        /^[a-f0-9]{64}$/u.test(ref.key ?? ""),
        "coverage",
        "Verified references require their source identity.",
      );
    } else {
      string(ref.reason);
    }
  }
};

export const validateInputs = function validateInputs(inputs) {
  requireThat(Array.isArray(inputs), "intent", "Expected original-source input versions.");

  for (const value of inputs) {
    object(value, ["key", "contentHash"]);
    requireThat(
      /^[a-f0-9]{64}$/u.test(value.key) && /^[a-f0-9]{64}$/u.test(value.contentHash),
      "lineage",
      "Invalid source version.",
    );
  }
};

export const validateCapture = function validateCapture(capture) {
  if (!capture) {
    return;
  }

  object(capture, ["status", "contentHash", "reason"], ["status", "reason"]);
  requireThat(
    ["verified", "missing", "pending"].includes(capture.status),
    "capture",
    "Invalid content assessment.",
  );
  string(capture.reason);

  if (capture.status === "verified") {
    requireThat(
      /^[a-f0-9]{64}$/u.test(capture.contentHash ?? ""),
      "capture",
      "Inspected source hash is required.",
    );
  }
};

export const validateCodeTest = async function validateCodeTest(test, policy, source) {
  object(test, ["command", "outcome", "evidenceFile", "evidenceHash"], ["command", "outcome"]);
  string(test.command);
  requireThat(
    ["passed", "failed", "not-run"].includes(test.outcome),
    "code_tests",
    "Unsupported test outcome.",
  );

  if (test.outcome === "not-run") {
    return;
  }

  const evidence = inside(policy.stateRoot, string(test.evidenceFile));
  const receiptText = await readPrivate(evidence, 1024 * 1024);
  requireThat(
    hash(receiptText) === test.evidenceHash,
    "code_tests",
    "An executed-test claim requires the exact private execution receipt.",
  );
  const receipt = JSON.parse(receiptText);
  requireThat(
    receipt.schemaVersion === 1 &&
      receipt.command === test.command &&
      receipt.repoId === source.repoId &&
      receipt.sourceHash === source.fileHash &&
      Number.isInteger(receipt.exitCode) &&
      (test.outcome === "passed") === (receipt.exitCode === 0),
    "code_tests",
    "Test receipt does not match the current source and outcome.",
  );
};

const validateCodeRecordInput = function validateCodeRecordInput(input) {
  requireThat(
    !["contentFile", "url", "inputs", "sourceUrl"].some((key) => input[key]) &&
      !input.references?.length,
    "code_record",
    "Code records use structured local-source evidence, not arbitrary aggregate inputs.",
  );
  string(input.id);

  const requiredFields = [
    "selection",
    "source",
    "problem",
    "useCase",
    "dependencies",
    "license",
    "tests",
    "adaptation",
    "status",
    "reviewedAt",
  ];

  const r = object(input.codeRecord, [...requiredFields, "assessmentSourceHash"], requiredFields);

  for (const value of [r.problem, r.useCase, r.license, r.adaptation, r.reviewedAt]) {
    string(value);
  }

  requireThat(
    !Number.isNaN(Date.parse(r.reviewedAt)),
    "code_record",
    "Review date must be an ISO timestamp.",
  );
  requireThat(
    ["candidate", "source-checked", "practically-validated"].includes(r.status),
    "code_record",
    "Unsupported code evidence status.",
  );
  requireThat(
    Array.isArray(r.dependencies) &&
      r.dependencies.length <= 30 &&
      r.dependencies.every((d) => isString(d) && d.length <= 500),
    "code_record",
    "Dependencies must be a bounded factual list.",
  );

  return r;
};

const validateCodeRecordTests = async function validateCodeRecordTests(r, p, source) {
  requireThat(
    Array.isArray(r.tests) && r.tests.length <= 10,
    "code_tests",
    "Use bounded test evidence.",
  );

  const testChecks = await Promise.allSettled(
    r.tests.map((test) => validateCodeTest(test, p, source)),
  );

  for (const check of testChecks) {
    if (check.status === "rejected") {
      throw check.reason;
    }
  }

  requireThat(
    r.status !== "practically-validated" || r.tests.some((t) => t.outcome === "passed"),
    "code_tests",
    "Practical validation requires an actual passing execution receipt.",
  );
};

const validateAssessment = (r, source) => {
  const assessmentChanged =
    r.assessmentSourceHash !== undefined && r.assessmentSourceHash !== source.fileHash;

  if (r.assessmentSourceHash !== undefined) {
    requireThat(
      /^[a-f0-9]{64}$/u.test(r.assessmentSourceHash),
      "code_record",
      "Invalid assessment fingerprint.",
    );
  }

  requireThat(
    !assessmentChanged || (r.status === "candidate" && r.tests.length === 0),
    "code_record",
    "Changed assessed sources must clear technical qualification and test claims.",
  );

  return assessmentChanged;
};

export const codeRecordValidation = Object.freeze({
  assessment: validateAssessment,
  input: validateCodeRecordInput,
  tests: validateCodeRecordTests,
});
