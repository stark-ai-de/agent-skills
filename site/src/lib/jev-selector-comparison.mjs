// Admission boundary for the seven-product campaign. No fixture or partial run is a report.
import { createHash } from "node:crypto";
import { validateSelectorCases, validateSelectorDefinitions } from "./jev-selector-definitions.mjs";
import { validateSelectorObservations } from "./jev-selector-observations.mjs";
import { groupSelectorObservations } from "./jev-selector-groups.mjs";
import { presentSelectorRows } from "./jev-selector-presentation.mjs";
import { validateSelectorProtocol } from "./jev-selector-protocol.mjs";

import { parseSelectorReport } from "./jev-selector-schema.mjs";

export const selectorArms = [
  "jev",
  "hussi",
  "skill_picker",
  "suggester",
  "skillranker",
  "lomesh",
  "native",
];

const chartArms = selectorArms.filter((arm) => arm !== "suggester");

/**
 * @param {string} message - Evidence contract failure.
 * @returns {never} Always throws the evidence error.
 */
const fail = (message) => {
  throw new Error(`Jev selector comparison: ${message}`);
};

/** @type {import("./jev-selector-contract.d.mts").AssertReport} */
const assertReport = (condition, message) => {
  if (!condition) {
    fail(message);
  }
};

/**
 * @param {unknown} value - Reported text field.
 * @returns {value is string} Whether the value is text.
 */
const isText = (value) => Object(value) !== value && String(value) === value;

/**
 * @param {string | undefined} value - Evidence digest.
 */
const digest = (value) => /^[a-f0-9]{64}$/u.test(value ?? "");

/**
 * @param {string} left - First timestamp.
 * @param {string} right - Second timestamp.
 */
const byTime = (left, right) => Date.parse(left) - Date.parse(right);

/**
 * @param {ReturnType<typeof presentSelectorRows>[number]} left - First qualified row.
 * @param {ReturnType<typeof presentSelectorRows>[number]} right - Second qualified row.
 */
const byMedian = (left, right) => {
  assertReport(
    left.medianSeconds !== null && right.medianSeconds !== null,
    "missing qualified timing",
  );

  return left.medianSeconds - right.medianSeconds;
};

/** @param {unknown} input - Published comparison JSON. */
export const selectorComparison = function selectorComparison(input) {
  const report = parseSelectorReport(input);
  const { p, repaired } = validateSelectorProtocol(report, { assertReport, isText, digest });

  const cases = validateSelectorCases(report, { assertReport, digest });

  validateSelectorDefinitions(report, { assertReport, isText, selectorArms });
  validateSelectorObservations(report, cases, {
    assertReport,
    digest,
    isText,
    repaired,
    selectorArms,
  });

  const grouped = groupSelectorObservations(report.observations, selectorArms);

  const allRows = presentSelectorRows(report.selectors, {
    grouped,
    chartArms,
    factors: report.audit.skill_speed_factor_vs_native,
    assertReport,
  });

  const rows = allRows.filter((row) => row.speedQualified).toSorted(byMedian);

  const excludedRows = allRows.filter((row) => !row.speedQualified);

  return summarizeComparison(report, { rows, excludedRows, grouped, protocol: p, repaired });
};

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Validated comparison report.
 * @param {{ rows: ReturnType<typeof import("./jev-selector-presentation.mjs").presentSelectorRows>, excludedRows: ReturnType<typeof import("./jev-selector-presentation.mjs").presentSelectorRows>, grouped: ReturnType<typeof import("./jev-selector-groups.mjs").groupSelectorObservations>, protocol: import("./jev-selector-schema.mjs").Protocol, repaired: boolean }} context - Qualified rows and measured groups.
 */
const summarizeComparison = (report, { rows, excludedRows, grouped, protocol, repaired }) => {
  const ours = grouped.jev.skill;
  const hussi = grouped.hussi.skill;

  assertReport(ours.medianMs !== null && hussi.medianMs !== null, "missing qualified timing");

  const inputSaving =
    ours.inputTokens !== null && hussi.inputTokens !== null && hussi.inputTokens > 0
      ? 100 * (1 - ours.inputTokens / hussi.inputTokens)
      : null;

  const times = report.observations.map((row) => row.started_at).toSorted(byTime);
  const ends = report.observations.map((row) => row.completed_at).toSorted(byTime);

  return {
    rows,
    allRows: [...rows, ...excludedRows],
    excludedRows,
    defaultId: "jev_session",
    baselineId: "native",
    inputSaving,
    hussiFactor: hussi.medianMs / ours.medianMs,
    catalogRecords: 132,
    skillObservations: 48,
    noneObservations: 16,
    displayedObservations: 384,
    measuredObservations: 448,
    nativeModel: protocol.native_model,
    nativeReasoning: protocol.native_reasoning,
    jevModel: [
      ...new Set(report.selectors.filter((s) => s.arm !== "native").map((s) => s.requested_model)),
    ].join(" / "),
    window: { started_at: times[0], completed_at: ends.at(-1) },
    dateLabel: [...new Set(report.observations.map((row) => row.started_at.slice(0, 10)))].join(
      " / ",
    ),
    previouslyExposed: true,
    deviations: report.deviations ?? [],
    repaired,
    measurementNote: repaired
      ? "Includes a separate repair window. Native CLI identity was not recorded for the first window; see method & scope."
      : null,
    evidencePath:
      "skill-evals/jev-capability-advisor/benchmarks/selector-comparison-2026-09-26.json",
    sourceReport: report,
    reportDigest: createHash("sha256").update(JSON.stringify(report)).digest("hex"),
  };
};
