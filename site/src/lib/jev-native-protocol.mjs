import { matchesFlag, sameSourceDigests } from "./jev-next-skill-evidence.mjs";
import Ajv2020 from "ajv/dist/2020.js";
import { nativeIdentity, fail } from "./jev-native-cases.mjs";

const { STUDY } = nativeIdentity;
const isString = new Ajv2020().compile({ type: "string" });
const SHA = /^[a-f0-9]{64}$/u;

/**
 * @param {string} value - Measured timestamp.
 */
const parseDate = (value) => (isString(value) ? Date.parse(value) : Number.NaN);

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 * @param {string} expectedSchema - Supported report schema.
 */
const validateComparison = function validateComparison(native, study, expectedSchema) {
  fail(native?.schema === expectedSchema, "missing or unsupported Native supplement");
  fail(native.comparison?.study_id === STUDY, "wrong comparison cohort");

  /** @type {("freeze_sha256" | "tasks_sha256" | "catalog_sha256")[]} */
  const fields = ["freeze_sha256", "tasks_sha256", "catalog_sha256"];

  for (const field of fields) {
    fail(native.comparison[field] === study.provenance[field], `Native ${field} mismatch`);
  }

  fail(
    sameSourceDigests(native.comparison.source_sha256, study.provenance.source_sha256.next_skill),
    "Native prepared a different runtime",
  );
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 */
const validateModel = function validateModel(native) {
  fail(
    native.model?.requested === "gpt-6-luna" &&
      native.model.reasoning === "medium" &&
      (native.model.resolved === null ||
        (isString(native.model.resolved) && native.model.resolved.trim().length > 0)),
    "Native model identity changed or fabricated",
  );
  fail(
    native.selection_profile === "next_skill" && native.additional_work === "unassessed",
    "Native used the wrong selection contract",
  );
  fail(native.statistics?.p95 === "nearest_rank", "Native percentile convention differs");
};

/**
 * @param {NonNullable<import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport["measurement"]>} m - Recorded measurement window.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 */
const validateMeasurementDates = function validateMeasurementDates(m, study) {
  fail(
    Number.isFinite(parseDate(m.started_at)) &&
      Number.isFinite(parseDate(m.completed_at)) &&
      parseDate(m.started_at) >= parseDate(study.window.summary_written_at) &&
      parseDate(m.completed_at) >= parseDate(m.started_at),
    "measurement dates invalid",
  );
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 */
const validateMeasurement = function validateMeasurement(native, study) {
  const m = native.measurement;

  const expected = {
    timing_scope: "preparation_plus_model_turn",
    deadline_seconds: 90,
    harness_retries: 0,
    warmup: 0,
    fallbacks: 0,
    jev_api_calls: 0,
    separate_measurement_window: true,
  };

  /** @type {(keyof typeof expected)[]} */
  const fields = [
    "timing_scope",
    "deadline_seconds",
    "harness_retries",
    "warmup",
    "fallbacks",
    "jev_api_calls",
    "separate_measurement_window",
  ];

  fail(
    m !== undefined && fields.every((field) => m[field] === expected[field]),
    "measurement protocol changed",
  );
  validateMeasurementDates(m, study);

  return m;
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 */
const validateAudit = function validateAudit(native) {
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
    fail(matchesFlag(native.audit?.[field], true), `raw audit ${field} failed or absent`);
  }
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 * @param {string} expectedSchema - Supported report schema.
 */
export const validateNativeProtocol = function validateNativeProtocol(
  native,
  study,
  expectedSchema,
) {
  validateComparison(native, study, expectedSchema);
  validateModel(native);
  const measurement = validateMeasurement(native, study);
  validateAudit(native);
  fail(
    native.counting?.planned === 64 &&
      native.counting.completed === 64 &&
      native.counting.missing === 0 &&
      native.observations?.length === 64,
    "Native schedule incomplete",
  );

  return measurement;
};
