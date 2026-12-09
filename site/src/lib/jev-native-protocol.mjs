import Ajv2020 from "ajv/dist/2020.js";
import { nativeIdentity, fail, members } from "./jev-native-cases.mjs";

const { STUDY, EXPECTED } = nativeIdentity;
const isString = new Ajv2020().compile({ type: "string" });
const SHA = /^[a-f0-9]{64}$/u;

const sourceEqual = (a, b) =>
  a &&
  b &&
  members(Object.keys(a), Object.keys(b)) &&
  Object.entries(a).every(([name, hash]) => SHA.test(hash) && b[name] === hash);

const parseDate = (value) => (isString(value) ? Date.parse(value) : Number.NaN);

const validateComparison = function validateComparison(native, study, expectedSchema) {
  fail(native?.schema === expectedSchema, "missing or unsupported Native supplement");
  fail(native.comparison?.study_id === STUDY, "wrong comparison cohort");

  for (const field of ["freeze_sha256", ...Object.keys(EXPECTED)]) {
    fail(native.comparison[field] === study.provenance[field], `Native ${field} mismatch`);
  }

  fail(
    sourceEqual(native.comparison.source_sha256, study.provenance.source_sha256.next_skill),
    "Native prepared a different runtime",
  );
};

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

const validateMeasurementDates = function validateMeasurementDates(m, study) {
  fail(
    Number.isFinite(parseDate(m.started_at)) &&
      Number.isFinite(parseDate(m.completed_at)) &&
      parseDate(m.started_at) >= parseDate(study.window.summary_written_at) &&
      parseDate(m.completed_at) >= parseDate(m.started_at),
    "measurement dates invalid",
  );
};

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

  fail(
    m && Object.entries(expected).every(([field, value]) => m[field] === value),
    "measurement protocol changed",
  );
  validateMeasurementDates(m, study);
};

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
    fail(native.audit?.[field] === true, `raw audit ${field} failed or absent`);
  }
};

export const validateNativeProtocol = function validateNativeProtocol(
  native,
  study,
  expectedSchema,
) {
  validateComparison(native, study, expectedSchema);
  validateModel(native);
  validateMeasurement(native, study);
  validateAudit(native);
  fail(
    native.counting?.planned === 64 &&
      native.counting.completed === 64 &&
      native.counting.missing === 0 &&
      native.observations?.length === 64,
    "Native schedule incomplete",
  );
};
