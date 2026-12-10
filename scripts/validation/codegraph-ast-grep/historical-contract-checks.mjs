import { hasUnsafeControlCharacter } from "./evidence-assertions.mjs";

const completePrompt = (text) =>
  text.length >= 300 &&
  /^## Synthetic fixture facts$/mu.test(text) &&
  /^## User prompt$/mu.test(text) &&
  text.includes("skills/engineering-workflows/codegraph-ast-grep/SKILL.md");

export const checkPublicCapture = (
  {
    promptPath,
    outputPath,
    gradingPath,
    promptArtifact,
    outputArtifact,
    gradingArtifact,
    caseLabel,
  },
  fail,
) => {
  const publicEvidence = [
    [promptPath, promptArtifact.text],
    [outputPath, outputArtifact.text],
    [gradingPath, gradingArtifact.text],
  ];

  for (const [artifactPath, text] of publicEvidence) {
    if (
      hasUnsafeControlCharacter(text) ||
      /(?:\/home\/|\/root\/|[A-Za-z]:\\Users\\|internal hostname|customer data|Bearer\s+[A-Za-z0-9._-]+)/iu.test(
        text,
      )
    ) {
      fail(`${artifactPath}: current behavioral evidence is not public-safe`);
    }
  }

  if (!completePrompt(promptArtifact.text)) {
    fail(`${caseLabel}: prompt is incomplete`);
  }

  if (outputArtifact.text.trim().length < 200) {
    fail(`${caseLabel}: captured output is empty or trivial`);
  }
};

const matchesCounts = (summary, counts) =>
  Object.entries(counts).every(([key, value]) => summary?.[key] === value);

const countPassingAssertions = (assertions, gradingPath, fail) => {
  let passed = 0;

  for (const assertion of assertions) {
    if (
      assertion.passed !== true ||
      assertion.failure_reason !== null ||
      Object(assertion.evidence) === assertion.evidence ||
      String(assertion.evidence) !== assertion.evidence ||
      assertion.evidence.trim().length < 10
    ) {
      fail(`${gradingPath}:${assertion.id}: assertion lacks a passing independent review`);
    } else {
      passed += 1;
    }
  }

  return passed;
};

const matchesGrade = (grading, id, assertions) =>
  grading?.schema_version === 1 &&
  grading.case_id === id &&
  Array.isArray(grading.assertions) &&
  JSON.stringify(grading.assertions.map((assertion) => assertion.id)) ===
    JSON.stringify(assertions);

export const checkIndependentGrade = (
  { entry, expected, gradingArtifact, gradingPath, caseLabel },
  fail,
) => {
  if (
    !Array.isArray(entry.contract_assertions) ||
    JSON.stringify(entry.contract_assertions) !== JSON.stringify(expected.contract_assertions)
  ) {
    fail(`${caseLabel}: contract assertions differ from the reviewed scenario`);

    return null;
  }

  const grading = gradingArtifact.value;

  if (!matchesGrade(grading, entry.id, expected.contract_assertions)) {
    fail(`${gradingPath}: grading IDs do not match the manifest contract in order`);

    return null;
  }

  const passed = countPassingAssertions(grading.assertions, gradingPath, fail);
  const failed = grading.assertions.length - passed;

  const counts = { passed, failed, total: grading.assertions.length };

  if (![grading.summary, entry.summary].every((summary) => matchesCounts(summary, counts))) {
    fail(`${caseLabel}: manifest and grading summaries do not reconcile`);
  }

  return { passed, failed };
};
