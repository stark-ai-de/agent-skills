import { validateRepairWindow } from "./jev-selector-protocol.mjs";

/**
 * @param {number | null} value - Recorded selection time.
 */
const numeric = (value) => value !== null && Number.isFinite(value) && value > 0;

/**
 * @param {number | null} value - Recorded provider usage.
 */
const usage = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-schema.mjs").Task} task - Frozen task metadata.
 */
const scoreSelection = (row, task) =>
  task.category === "none"
    ? row.status === "none" && row.selected_ids.length === 0
    : row.status === "selected" &&
      row.selected_ids.length === 1 &&
      task.allowed_ids.includes(row.selected_ids[0]) &&
      !task.forbidden_ids.includes(row.selected_ids[0]);

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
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

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-schema.mjs").Task} task - Frozen task metadata.
 * @param {import("./jev-selector-contract.d.mts").SelectorChecks} checks - Evidence validation predicates.
 */
const validateSelection = (row, task, checks) => {
  const { digest, isText } = checks;

  checks.assertReport(digest(row.raw_sha256), "missing raw evidence");

  const excludedIncomplete = validateSelectorTiming(row, checks.assertReport);

  checks.assertReport(
    (excludedIncomplete || ["selected", "none", "abstained"].includes(row.status)) &&
      Array.isArray(row.selected_ids) &&
      row.selected_ids.every((id) => isText(id)) &&
      new Set(row.selected_ids).size === row.selected_ids.length,
    "selection shape",
  );
  checks.assertReport(
    (row.status === "selected") === row.selected_ids.length > 0,
    "selection status mismatch",
  );

  checks.assertReport(row.correct === scoreSelection(row, task), "incorrect scoring");
  validateMeasurement(row, checks.assertReport);
};

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
const validateMeasurement = (row, assertReport) => {
  /** @type {("input_tokens" | "output_tokens" | "requests")[]} */
  const usageFields = ["input_tokens", "output_tokens", "requests"];

  for (const field of usageFields) {
    assertReport(usage(row[field]), `invalid ${field}`);
  }

  assertReport(
    Number.isFinite(Date.parse(row.started_at)) &&
      Date.parse(row.completed_at) >= Date.parse(row.started_at),
    "invalid measurement window",
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-schema.mjs").Task | undefined} task - Frozen task metadata.
 * @param {string[]} selectorArms - Measured selector identities.
 * @returns {task is import("./jev-selector-schema.mjs").Task} Whether the task matches the observation.
 */
const hasValidIdentity = (row, task, selectorArms) =>
  selectorArms.includes(row.arm) &&
  task !== undefined &&
  (row.rep === 0 || row.rep === 1) &&
  row.category === task.category;

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Schema validated comparison report.
 * @param {Map<string, import("./jev-selector-schema.mjs").Task>} cases - Frozen tasks by identity.
 * @param {import("./jev-selector-contract.d.mts").SelectorChecks & { repaired: boolean, selectorArms: string[] }} context - Evidence checks and report scope.
 */
export const validateSelectorObservations = (report, cases, context) => {
  const { digest, isText, repaired, selectorArms } = context;

  context.assertReport(
    Array.isArray(report.observations) && report.observations.length === 448,
    "incomplete observations",
  );
  /** @type {Set<string>} */
  const seen = new Set();

  for (const row of report.observations) {
    const key = `${row.arm}/${row.case_id}/${row.rep}`;
    const task = cases.get(row.case_id);

    context.assertReport(
      hasValidIdentity(row, task, selectorArms) && !seen.has(key),
      "invalid or duplicate observation",
    );
    seen.add(key);
    validateSelection(row, task, { assertReport: context.assertReport, digest, isText });

    if (repaired) {
      validateRepairWindow(row, report.measurement_windows, context.assertReport);
    }
  }

  if (repaired) {
    context.assertReport(
      report.observations.filter((row) => row.window_id === "repair").length === 72 &&
        report.observations.filter((row) => row.arm === "native" && row.window_id === "repair")
          .length === 8,
      "repair observation count",
    );
  }
};
