import { matchesFlag } from "./jev-next-skill-evidence.mjs";

/**
 * @param {Record<string, unknown> | undefined} actual - Recorded fields.
 * @param {Record<string, unknown>} expected - Required field values.
 */
const matchesFields = (actual, expected) =>
  Object.entries(expected).every(([key, value]) => actual?.[key] === value);

/**
 * @param {import("./jev-selector-schema.mjs").Protocol} protocol - Recorded execution protocol.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
const checkExecution = (protocol, assertReport) => {
  assertReport(
    matchesFields(protocol, {
      catalog_size: 132,
      skill_tasks: 24,
      none_tasks: 8,
      repetitions: 2,
    }),
    "wrong cohort",
  );
  assertReport(
    matchesFields(protocol, {
      native_model: "gpt-6-luna",
      native_reasoning: "low",
    }),
    "wrong Native model or reasoning",
  );
  assertReport(
    matchesFields(protocol, {
      harness_retries: 0,
      warmups: 0,
      decision_cache: false,
      concurrent_jev_calls: 1,
    }),
    "wrong execution protocol",
  );
  assertReport(
    matchesFields(protocol, {
      p95: "nearest_rank",
      timing_scope: "full_selection_without_process_startup",
    }),
    "wrong statistics or timing scope",
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport["deviations"]} deviations - Disclosed protocol deviations.
 * @param {Pick<import("./jev-selector-contract.d.mts").SelectorChecks, "isText" | "digest">} checks - Evidence validation predicates.
 */
const hasDeviationEvidence = (deviations, { isText, digest }) => {
  const expected = [
    "original_quota_stop_missed",
    "original_cli_identity_unrecorded",
    "separate_repair_window",
  ];

  return (
    Array.isArray(deviations) &&
    deviations.length === expected.length &&
    expected.every((code) =>
      deviations.some(
        (row) =>
          row.code === code &&
          isText(row.detail) &&
          row.detail.length > 0 &&
          digest(row.evidence_sha256),
      ),
    )
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport["measurement_windows"]} windows - Recorded measurement windows.
 */
const hasRepairWindows = (windows) =>
  Array.isArray(windows) &&
  windows.length === 2 &&
  matchesFields(windows[0], { id: "original", attempts: 448 }) &&
  matchesFields(windows[1], { id: "repair", attempts: 72 });

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Schema validated comparison report.
 * @param {import("./jev-selector-contract.d.mts").SelectorChecks} checks - Evidence validation predicates.
 */
const checkRepair = (report, checks) => {
  const { isText, digest } = checks;

  checks.assertReport(
    matchesFields(report.audit, {
      protocol_compliance: false,
      deviations_reviewed: true,
      repair_protocol_compliance: true,
    }),
    "repair audit incomplete",
  );
  checks.assertReport(
    hasDeviationEvidence(report.deviations, { isText, digest }),
    "missing deviation evidence",
  );
  checks.assertReport(
    matchesFields(report.attempt_history, {
      total: 520,
      selected: 448,
      superseded: 72,
      original_errors: 96,
      repair_errors: 0,
    }),
    "incomplete attempt history",
  );
  checks.assertReport(hasRepairWindows(report.measurement_windows), "missing repair window");
  checks.assertReport(
    digest(report.provenance?.repair_freeze_sha256) &&
      digest(report.provenance?.source_audit_sha256),
    "missing repair audit provenance",
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Schema validated comparison report.
 * @param {import("./jev-selector-contract.d.mts").SelectorChecks} checks - Evidence validation predicates.
 */
export const validateSelectorProtocol = (report, checks) => {
  const { protocol: p, audit } = report;

  checkExecution(p, checks.assertReport);
  checks.assertReport(
    matchesFields(audit, {
      passed: true,
      independent: true,
      source_equivalence: true,
      raw_reconstruction: true,
    }),
    "audit incomplete",
  );

  const repaired = audit.qualification === "qualified_with_disclosed_deviations";

  if (repaired) {
    checkRepair(report, checks);
  } else {
    checks.assertReport(
      matchesFlag(audit.protocol_compliance, true) &&
        (!report.deviations || report.deviations.length === 0),
      "execution protocol not qualified",
    );
  }

  return { p, repaired };
};

/**
 * @param {import("./jev-selector-schema.mjs").Observation} row - Recorded observation.
 * @param {import("./jev-selector-schema.mjs").SelectorReport["measurement_windows"]} windows - Recorded measurement windows.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
export const validateRepairWindow = (row, windows, assertReport) => {
  const window = windows?.find((entry) => entry.id === row.window_id);

  assertReport(
    window !== undefined &&
      Date.parse(window.started_at) <= Date.parse(row.started_at) &&
      Date.parse(window.completed_at) >= Date.parse(row.completed_at),
    "observation outside its window",
  );
  assertReport(
    row.arm !== "lomesh" || row.window_id === "repair",
    "Lomesh requires corrected timing",
  );
  assertReport(
    row.window_id !== "repair" || ["native", "lomesh"].includes(row.arm),
    "unexpected repeated arm",
  );
};
