const matchesFields = (actual, expected) =>
  Object.entries(expected).every(([key, value]) => actual?.[key] === value);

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

const hasRepairWindows = (windows) =>
  Array.isArray(windows) &&
  windows.length === 2 &&
  matchesFields(windows[0], { id: "original", attempts: 448 }) &&
  matchesFields(windows[1], { id: "repair", attempts: 72 });

const checkRepair = (report, { assertReport, isText, digest }) => {
  assertReport(
    matchesFields(report.audit, {
      protocol_compliance: false,
      deviations_reviewed: true,
      repair_protocol_compliance: true,
    }),
    "repair audit incomplete",
  );
  assertReport(
    hasDeviationEvidence(report.deviations, { isText, digest }),
    "missing deviation evidence",
  );
  assertReport(
    matchesFields(report.attempt_history, {
      total: 520,
      selected: 448,
      superseded: 72,
      original_errors: 96,
      repair_errors: 0,
    }),
    "incomplete attempt history",
  );
  assertReport(hasRepairWindows(report.measurement_windows), "missing repair window");
  assertReport(
    digest(report.provenance?.repair_freeze_sha256) &&
      digest(report.provenance?.source_audit_sha256),
    "missing repair audit provenance",
  );
};

export const validateSelectorProtocol = (report, checks) => {
  const { assertReport } = checks;
  const { protocol: p, audit } = report;

  checkExecution(p, assertReport);
  assertReport(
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
    assertReport(
      audit.protocol_compliance === true && (!report.deviations || report.deviations.length === 0),
      "execution protocol not qualified",
    );
  }

  return { p, repaired };
};

export const validateRepairWindow = (row, windows, assertReport) => {
  const window = windows.find((entry) => entry.id === row.window_id);

  assertReport(
    window &&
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
