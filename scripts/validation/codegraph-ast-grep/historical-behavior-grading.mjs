import { evaluateAssertion, gradingDefinitionHash } from "./evidence-assertions.mjs";

const validEvidence = (value) =>
  Object(value) !== value && String(value) === value && value.trim().length >= 10;

const regradeAssertions = ({ assertions, gradingPath, output }, fail) => {
  const seenAssertionIds = new Set();
  let passed = 0;

  for (const assertion of assertions) {
    const assertionLabel = `${gradingPath}:${assertion.id || "<missing-id>"}`;

    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(assertion.id ?? "") ||
      seenAssertionIds.has(assertion.id)
    ) {
      fail(`${assertionLabel}: assertion id must be unique kebab-case`);
    }

    seenAssertionIds.add(assertion.id);

    if (!validEvidence(assertion.evidence)) {
      fail(`${assertionLabel}: stored review evidence is missing`);
    }

    const computed = evaluateAssertion(assertion, output);

    if (assertion.passed !== computed) {
      fail(`${assertionLabel}: stored passed=${assertion.passed} but regrade=${computed}`);
    }

    passed += Number(computed);
  }

  return passed;
};

const checkSummaries = ({ grading, gradingPath, entry, caseLabel, passed, total }, fail) => {
  const failed = total - passed;

  for (const [label, summary] of [
    [gradingPath, grading.summary],
    [caseLabel, entry.summary],
  ]) {
    if (
      !Object.entries({ passed, failed, total }).every(([key, value]) => summary?.[key] === value)
    ) {
      fail(`${label}: summary does not match machine-regraded totals ${passed}/${total}`);
    }
  }

  if (failed > 0) {
    fail(`${gradingPath}: ${failed} behavioral assertion(s) failed`);
  }
};

export const gradeHistoricalBehavior = (
  { grading, gradingPath, entry, expectedCase, caseLabel, output },
  fail,
) => {
  if (
    grading.schema_version !== 1 ||
    grading.case_id !== entry.id ||
    !Array.isArray(grading.assertions) ||
    grading.assertions.length === 0
  ) {
    fail(`${gradingPath}: invalid grading schema or case linkage`);

    return null;
  }

  if (
    grading.assertions.length !== 7 ||
    (expectedCase &&
      gradingDefinitionHash(grading.assertions) !== expectedCase.grading_definition_sha256)
  ) {
    fail(`${gradingPath}: assertion definitions differ from the reviewed seven-item schema`);
  }

  const passed = regradeAssertions({ assertions: grading.assertions, gradingPath, output }, fail);
  const total = grading.assertions.length;

  checkSummaries({ grading, gradingPath, entry, caseLabel, passed, total }, fail);

  return total;
};
