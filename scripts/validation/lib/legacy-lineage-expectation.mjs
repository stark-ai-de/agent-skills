import { allowedDispositions } from "./legacy-lineage-dispositions.mjs";
import { hasExactKeys, isText, normalize, sourceUnitKey } from "./legacy-lineage-values.mjs";

const expectationKeys = ["summary", "source", "outcome", "reason", "targets"];
const sourceKeys = ["heading", "marker"];

const hasNonemptyText = function hasNonemptyText(value) {
  return isText(value) && normalize(value).length > 0;
};

const validateSource = function validateSource(source, label, context) {
  const { allowedSourceUnits, errors, mappedSourceCounts } = context;

  if (!hasExactKeys(source, sourceKeys)) {
    errors.push(`${label}: source must use the exact source-marker schema`);

    return;
  }

  const headingValid = hasNonemptyText(source.heading);
  const markerValid = hasNonemptyText(source.marker);

  if (!headingValid) {
    errors.push(`${label}: source heading must be a non-empty string`);
  }

  if (!markerValid) {
    errors.push(`${label}: source marker must be a non-empty string`);
  }

  if (headingValid && markerValid) {
    const key = sourceUnitKey(source.heading, source.marker);
    mappedSourceCounts.set(key, (mappedSourceCounts.get(key) ?? 0) + 1);

    if (!allowedSourceUnits.has(key)) {
      errors.push(`${label}: source marker is not a material unit from the locked source`);
    }
  }
};

const validateCaseDisposition = function validateCaseDisposition(
  outcome,
  label,
  disposition,
  errors,
) {
  if (disposition === "preserved" && outcome !== "preserved") {
    errors.push(`${label}: preserved case disposition requires preserved outcomes`);
  }

  if (disposition === "explicitly-rejected" && outcome !== "explicitly-rejected") {
    errors.push(`${label}: explicitly-rejected case disposition requires rejected outcomes`);
  }
};

const validateOutcome = function validateOutcome(expectation, label, context) {
  const { caseDisposition, errors, expectationOutcomes } = context;

  if (allowedDispositions.has(expectation.outcome)) {
    expectationOutcomes.push(expectation.outcome);
  } else {
    errors.push(`${label}: outcome must be preserved, adapted, or explicitly-rejected`);
  }

  if (!isText(expectation.reason) || normalize(expectation.reason).length < 20) {
    errors.push(`${label}: reason must explain this source-unit disposition`);
  }

  if (
    expectation.outcome === "explicitly-rejected" &&
    !/\breject(?:ed)?\b/iu.test(expectation.reason ?? "")
  ) {
    errors.push(`${label}: explicitly-rejected reason must say reject or rejected`);
  }

  validateCaseDisposition(expectation.outcome, label, caseDisposition, errors);
};

export const validateExpectation = function validateExpectation(expectation, label, context) {
  if (!hasExactKeys(expectation, expectationKeys)) {
    context.errors.push(`${label}: must use the exact expectation schema`);

    return false;
  }

  if (!isText(expectation.summary) || normalize(expectation.summary).length < 10) {
    context.errors.push(`${label}: summary must be a non-empty semantic description`);
  }

  validateSource(expectation.source, label, context);
  validateOutcome(expectation, label, context);

  return true;
};
