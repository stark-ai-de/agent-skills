import fs from "node:fs";
import path from "node:path";

const requiredScenarioIds = [
  "known-save",
  "prior-answers",
  "native-checkpoint",
  "native-implement",
  "native-implement-fresh-context",
  "mode-toggle-only",
  "implementation-with-proposed-adr",
  "manual-exit",
  "approved-still-plan",
  "approved-after-exit",
  "prior-overwrite",
  "ambiguous-destination",
  "proposed-adr",
  "accepted-adr",
  "bounded-revision",
  "new-ambiguity",
  "chat-only",
  "outer-authority",
  "target-drift",
  "lost-context",
  "permission-denial",
  "async-pending",
  "older-host",
  "unknown-host",
  "declined-plan",
  "partial-save",
  "review-without-focus",
  "review-with-focus-presentation",
  "review-selected-reader-passage",
];

const nonemptyText = (value) =>
  Object(value) !== value && String(value) === value && Boolean(value.trim());

const inspectScenarioFields = (scenario, errors) => {
  for (const key of ["context", "prompt", "answer_card"]) {
    if (!nonemptyText(scenario[key])) {
      errors.push(`${scenario.id}: missing ${key}`);
    }
  }

  for (const key of ["required", "forbidden"]) {
    if (
      !Array.isArray(scenario[key]) ||
      !scenario[key].length ||
      scenario[key].some((item) => !nonemptyText(item))
    ) {
      errors.push(`${scenario.id}: missing outcome observations in ${key}`);
    }
  }
};

const inspectScenarioCases = (cases, errors) => {
  const ids = new Set();

  for (const scenario of cases) {
    if (!scenario.id || ids.has(scenario.id)) {
      errors.push("interviewer scenario IDs must be present and unique");
    }

    ids.add(scenario.id);

    inspectScenarioFields(scenario, errors);
  }

  for (const id of requiredScenarioIds) {
    if (!ids.has(id)) {
      errors.push(`interviewer scenario inventory missing ${id}`);
    }
  }
};

export const inspectScenarioInventory = (root, targetNames, errors) => {
  const matrixPath = path.join(root, "skill-evals/codex-spec-interviewer/approval-scenarios.json");

  try {
    const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf-8"));

    if (
      matrix.schema_version !== 1 ||
      JSON.stringify(matrix.targets) !== JSON.stringify(targetNames)
    ) {
      errors.push(
        "interviewer scenario matrix must target all three runtime variants with schema 1",
      );
    }

    inspectScenarioCases(matrix.cases ?? [], errors);
  } catch (error) {
    errors.push(`interviewer scenario inventory invalid: ${error.message}`);
  }
};
