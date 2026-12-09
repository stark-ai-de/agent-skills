import { validateRepairWindow } from "./jev-selector-protocol.mjs";

const numeric = (value) => Number.isFinite(value) && value > 0;
const usage = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);

const scoreSelection = (row, task) =>
  task.category === "none"
    ? row.status === "none" && row.selected_ids.length === 0
    : row.status === "selected" &&
      row.selected_ids.length === 1 &&
      task.allowed_ids.includes(row.selected_ids[0]) &&
      !task.forbidden_ids.includes(row.selected_ids[0]);

const validateSelectorTiming = (row, assertReport) => {
  const excludedIncomplete =
    row.arm === "suggester" &&
    row.error === "too_many_batch_candidates; narrow catalog" &&
    row.status === "error";

  assertReport(
    excludedIncomplete
      ? row.selector_ms === null || numeric(row.selector_ms)
      : row.error === null && numeric(row.selector_ms),
    "error or missing raw timing",
  );

  return excludedIncomplete;
};

const validateSelection = (row, task, { assertReport, digest, isText }) => {
  assertReport(digest(row.raw_sha256), "missing raw evidence");

  const excludedIncomplete = validateSelectorTiming(row, assertReport);

  assertReport(
    (excludedIncomplete || ["selected", "none", "abstained"].includes(row.status)) &&
      Array.isArray(row.selected_ids) &&
      row.selected_ids.every((id) => isText(id)) &&
      new Set(row.selected_ids).size === row.selected_ids.length,
    "selection shape",
  );
  assertReport(
    (row.status === "selected") === row.selected_ids.length > 0,
    "selection status mismatch",
  );

  assertReport(row.correct === scoreSelection(row, task), "incorrect scoring");
  validateMeasurement(row, assertReport);
};

const validateMeasurement = (row, assertReport) => {
  for (const field of ["input_tokens", "output_tokens", "requests"]) {
    assertReport(usage(row[field]), `invalid ${field}`);
  }

  assertReport(
    Number.isFinite(Date.parse(row.started_at)) &&
      Date.parse(row.completed_at) >= Date.parse(row.started_at),
    "invalid measurement window",
  );
};

const hasValidIdentity = (row, task, selectorArms) =>
  selectorArms.includes(row.arm) &&
  task &&
  (row.rep === 0 || row.rep === 1) &&
  row.category === task.category;

export const validateSelectorObservations = (
  report,
  cases,
  { assertReport, digest, isText, repaired, selectorArms },
) => {
  assertReport(
    Array.isArray(report.observations) && report.observations.length === 448,
    "incomplete observations",
  );
  const seen = new Set();

  for (const row of report.observations) {
    const key = `${row.arm}/${row.case_id}/${row.rep}`;
    const task = cases.get(row.case_id);

    assertReport(
      hasValidIdentity(row, task, selectorArms) && !seen.has(key),
      "invalid or duplicate observation",
    );
    seen.add(key);
    validateSelection(row, task, { assertReport, digest, isText });

    if (repaired) {
      validateRepairWindow(row, report.measurement_windows, assertReport);
    }
  }

  if (repaired) {
    assertReport(
      report.observations.filter((row) => row.window_id === "repair").length === 72 &&
        report.observations.filter((row) => row.arm === "native" && row.window_id === "repair")
          .length === 8,
      "repair observation count",
    );
  }
};
