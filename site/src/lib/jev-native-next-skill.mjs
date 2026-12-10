/**
 * Validate a normalized Native supplement while retaining every measured outcome.
 * Call nextSkillComparison(originalReport) before passing its hidden32 study.
 * This pure module performs no I/O, credential access, model calls or writes.
 */
import { measurementSeries } from "./jev-measurement-series.mjs";
import { CATEGORIES, median, sameMembers, sameSourceDigests } from "./jev-next-skill-evidence.mjs";

/** @typedef {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} NativeNextSkillReport */
/** @typedef {import("./jev-native-next-skill-contract.d.mts").NativeObservation} NativeObservation */
/** @typedef {import("./jev-next-skill-contract.d.mts").NextSkillStudy} NextSkillStudy */
export const NATIVE_SCHEMA = "jev-native-next-skill-supplement/v1";
const STUDY = "next-skill-hidden32";
const SHA = /^[a-f0-9]{64}$/;
const CODE = /^[0-9]{3}$/;
const EXPECTED = {
  tasks_sha256: "73c945cea4c8db97975690084e40c9d618a705c59d8d01d4b2764b7fa6d47301",
  catalog_sha256: "4f7b6e2d7a71d495bce85cae62eaf0a104289f156eab9e948ef96b9e1f93759e",
};
/** @param {boolean} ok - Evidence predicate. @param {string} why - Failure context. */
const fail = (ok, why) => {
  if (!ok) throw new Error(`Native next-skill comparison: ${why}`);
};
/** @param {string[]} value - Published scoring codes. */
const codes = (value) =>
  Array.isArray(value) &&
  value.every((code) => typeof code === "string" && CODE.test(code)) &&
  new Set(value).size === value.length;
/** @param {number} value - Observed measurement. */
const finite = (value) => typeof value === "number" && Number.isFinite(value);
/** @param {{case_id: string, rep: number}} row - Observation identity. */
const key = (row) => `${row.case_id}:${row.rep}`;
/** @param {number[]} values - Observations. */
const p95 = (values) => [...values].sort((x, y) => x - y)[Math.ceil(values.length * 0.95) - 1];
/** @param {string} value - Measured timestamp. */
const parseDate = (value) => (typeof value === "string" ? Date.parse(value) : NaN);

/** @param {NextSkillStudy} study - Validated confirmation cohort. */
function expectedCases(study) {
  measurementSeries(study);
  fail(
    study?.study_id === STUDY &&
      Object.is(study.comparison_valid, true) &&
      Object.is(study.gate?.passed, true) &&
      Object.is(study.all_recorded_invariants_passed, true) &&
      study.halt_reason === null,
    "invalid original confirmation",
  );
  for (const [field, expected] of Object.entries(EXPECTED)) {
    fail(study.provenance?.[field] === expected, `original ${field} changed`);
  }
  const rows = study.observations.filter((row) => row.arm === "jev_next_skill");
  fail(
    rows.length === 64 && new Set(rows.map(key)).size === 64,
    "original task/repetition coverage changed",
  );
  /** @type {Map<string, {category: string, reps: number[]}>} */
  const cases = new Map();
  for (const row of rows) {
    fail(
      [0, 1].includes(row.rep) && ["skill", "none"].includes(row.category),
      "invalid original task category/repetition",
    );
    const seen = cases.get(row.case_id) ?? { category: row.category, reps: [] };
    fail(seen.category === row.category, "original task category varies");
    seen.reps.push(row.rep);
    cases.set(row.case_id, seen);
  }
  fail(
    cases.size === 32 &&
      [...cases.values()].every((item) => sameMembers(item.reps, [0, 1])) &&
      [...cases.values()].filter((item) => item.category === "skill").length === 24,
    "original 24 skill / 8 NONE split changed",
  );
  return new Map(rows.map((row) => [key(row), row.category]));
}

/** @param {NativeObservation[]} rows - Validated Native observations. */
function summarize(rows) {
  const times = rows.map((row) => row.selector_ms);
  return {
    n: rows.length,
    completed: rows.length,
    missing: 0,
    correct: rows.filter((row) => row.correct).length,
    errors: rows.filter((row) => row.error !== null).length,
    timeouts: rows.filter((row) => row.timed_out).length,
    timed_observations: times.length,
    missing_timing: 0,
    median_ms: median(times),
    p95_ms: p95(times),
  };
}

/**
 * @param {NativeNextSkillReport} native - Audited Native supplement.
 * @param {NextSkillStudy} study - Qualified hidden32 cohort.
 */
export function joinNativeNextSkill(native, study) {
  const pairs = expectedCases(study);
  fail(native?.schema === NATIVE_SCHEMA, "missing or unsupported Native supplement");
  fail(native.comparison?.study_id === STUDY, "wrong comparison cohort");
  for (const field of ["freeze_sha256", ...Object.keys(EXPECTED)]) {
    fail(native.comparison[field] === study.provenance[field], `Native ${field} mismatch`);
  }
  fail(
    sameSourceDigests(native.comparison.source_sha256, study.provenance.source_sha256.next_skill),
    "Native prepared a different runtime",
  );
  fail(
    native.model?.requested === "gpt-6-luna" &&
      native.model.reasoning === "medium" &&
      (native.model.resolved === null ||
        (typeof native.model.resolved === "string" && native.model.resolved.trim().length > 0)),
    "Native model identity changed or fabricated",
  );
  fail(
    native.selection_profile === "next_skill" && native.additional_work === "unassessed",
    "Native used the wrong selection contract",
  );
  fail(native.statistics?.p95 === "nearest_rank", "Native percentile convention differs");
  const m = native.measurement;
  fail(
    m !== undefined &&
      m.timing_scope === "preparation_plus_model_turn" &&
      m.deadline_seconds === 90 &&
      m.harness_retries === 0 &&
      m.warmup === 0 &&
      m.fallbacks === 0 &&
      m.jev_api_calls === 0 &&
      Object.is(m.separate_measurement_window, true),
    "measurement protocol changed",
  );
  fail(
    Number.isFinite(parseDate(m.started_at)) &&
      Number.isFinite(parseDate(m.completed_at)) &&
      parseDate(m.started_at) >= parseDate(study.window.summary_written_at) &&
      parseDate(m.completed_at) >= parseDate(m.started_at),
    "measurement dates invalid",
  );
  for (const field of [
    "freeze",
    "adapter",
    "schema",
    "schedule",
    "input_proof",
    "raw_results",
    "audit",
  ]) {
    fail(SHA.test(native.provenance?.[`${field}_sha256`] ?? ""), `missing ${field} provenance`);
  }
  for (const field of [
    "passed",
    "source_equivalence",
    "profile",
    "argv",
    "scoring",
    "raw_events",
    "process_cleanup",
  ]) {
    fail(Object.is(native.audit?.[field], true), `raw audit ${field} failed or absent`);
  }
  fail(
    native.counting?.planned === 64 &&
      native.counting.completed === 64 &&
      native.counting.missing === 0 &&
      native.observations?.length === 64,
    "Native schedule incomplete",
  );
  /** @type {Set<string>} */
  const seen = new Set();
  for (const row of native.observations) {
    fail(
      typeof row.case_id === "string" &&
        [0, 1].includes(row.rep) &&
        pairs.get(key(row)) === row.category &&
        !seen.has(key(row)),
      "Native has unpaired, duplicate or recategorized observations",
    );
    seen.add(key(row));
    fail(
      typeof row.correct === "boolean" &&
        (row.error === null || (typeof row.error === "string" && row.error.length > 0)) &&
        typeof row.timed_out === "boolean" &&
        Array.isArray(row.invariant_violations) &&
        row.invariant_violations.length === 0,
      "invalid outcome/invariant accounting",
    );
    // Never turn a missing turn event or censored deadline into a fast bar.
    fail(
      !row.timed_out &&
        finite(row.selector_ms) &&
        row.selector_ms > 0 &&
        finite(row.preparation_ms) &&
        row.preparation_ms >= 0 &&
        finite(row.model_turn_ms) &&
        row.model_turn_ms > 0 &&
        Math.abs(row.selector_ms - row.preparation_ms - row.model_turn_ms) <= 0.001,
      "missing, censored or inconsistent timing; cannot publish Native factor",
    );
    fail(
      ["next_skill", "none", "clarify", "error"].includes(row.status) &&
        codes(row.selected_codes) &&
        row.selected_codes.length <= 1 &&
        (row.status === "next_skill") === (row.selected_codes.length === 1) &&
        (row.status === "error") === (row.error !== null),
      "malformed native answer",
    );
    fail(
      codes(row.allowed_codes) &&
        codes(row.forbidden_codes) &&
        (row.category === "skill" ? row.allowed_codes.length > 0 : row.allowed_codes.length === 0),
      "missing or malformed sanitized scoring metadata",
    );
    const correct =
      row.error === null &&
      (row.category === "none"
        ? row.status === "none" && row.selected_codes.length === 0
        : row.status === "next_skill" &&
          row.allowed_codes.includes(row.selected_codes[0]) &&
          !row.forbidden_codes.includes(row.selected_codes[0]));
    fail(row.correct === correct, "correctness disagrees with accepted-answer scoring");
  }
  fail(seen.size === pairs.size, "Native case set differs");
  /** @type {Record<string, ReturnType<typeof summarize>>} */
  const groups = {};
  fail(sameMembers(Object.keys(native.groups ?? {}), CATEGORIES), "missing Native groups");
  for (const category of CATEGORIES) {
    groups[category] = summarize(
      native.observations.filter((row) => category === "all" || row.category === category),
    );
    for (const [field, expected] of Object.entries(groups[category])) {
      fail(
        native.groups[category]?.[field] === expected,
        `${category}/${field} differs from all observations`,
      );
    }
  }
  const nativeMedianMs = groups.skill.median_ms;
  const rows = ["jev_next_skill", "hussi_original", "hussi_session_control"].map((id) => {
    const skill = study.groups.skill[id];
    const none = study.groups.none[id];
    const medianMs = skill.selection_latency_ms.median;
    return {
      id,
      medianMs,
      factor: skill.errors === 0 && groups.skill.errors === 0 ? nativeMedianMs / medianMs : null,
      correct: skill.correct,
      n: skill.n,
      noneCorrect: none.correct,
      noneN: none.n,
      errors: study.groups.all[id].errors,
    };
  });
  rows.push({
    id: "native",
    medianMs: nativeMedianMs,
    factor: null,
    correct: groups.skill.correct,
    n: groups.skill.n,
    noneCorrect: groups.none.correct,
    noneN: groups.none.n,
    errors: groups.all.errors,
  });
  return {
    studyId: STUDY,
    selectionProfile: "next_skill",
    additionalWork: "unassessed",
    skillObservations: 48,
    noneObservations: 16,
    uniqueTasks: 32,
    defaultId: "jev_next_skill",
    baselineId: "native",
    model: native.model,
    measurement: native.measurement,
    nativeGroups: groups,
    newCompletedExecutions: native.counting.completed,
    rows: rows.sort((a, b) => a.medianMs - b.medianMs),
  };
}
