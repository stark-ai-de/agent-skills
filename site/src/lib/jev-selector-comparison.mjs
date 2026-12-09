// Admission boundary for the seven-product campaign. No fixture or partial run is a report.
import { createHash } from "node:crypto";
import { validateSelectorCases, validateSelectorDefinitions } from "./jev-selector-definitions.mjs";
import { validateSelectorObservations } from "./jev-selector-observations.mjs";
import { groupSelectorObservations } from "./jev-selector-groups.mjs";
import { presentSelectorRows } from "./jev-selector-presentation.mjs";
import { validateSelectorProtocol } from "./jev-selector-protocol.mjs";

export const SELECTOR_SCHEMA = "jev-selector-comparison/v1";

export const selectorArms = [
  "jev",
  "hussi",
  "skill_picker",
  "suggester",
  "skillranker",
  "lomesh",
  "native",
];

export const chartArms = selectorArms.filter((arm) => arm !== "suggester");

const fail = (message) => {
  throw new Error(`Jev selector comparison: ${message}`);
};

const assertReport = (condition, message) => {
  if (!condition) {
    fail(message);
  }
};

const isText = (value) => Object(value) !== value && String(value) === value;

const digest = (value) => /^[a-f0-9]{64}$/u.test(value ?? "");
const byTime = (left, right) => Date.parse(left) - Date.parse(right);

export const selectorComparison = function selectorComparison(report) {
  assertReport(report?.schema === SELECTOR_SCHEMA, "missing or unsupported report");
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

  const rows = allRows
    .filter((row) => row.speedQualified)
    .toSorted((left, right) => left.medianSeconds - right.medianSeconds);

  const excludedRows = allRows.filter((row) => !row.speedQualified);

  return summarizeComparison(report, { rows, excludedRows, grouped, protocol: p, repaired });
};

const summarizeComparison = (report, { rows, excludedRows, grouped, protocol, repaired }) => {
  const ours = grouped.jev.skill;
  const hussi = grouped.hussi.skill;

  const inputSaving =
    ours.inputTokens !== null && hussi.inputTokens > 0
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
