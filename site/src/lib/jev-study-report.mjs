import { matchesFlag, sameMembers, sameSourceDigests } from "./jev-next-skill-evidence.mjs";
import { measurementSeries } from "./jev-measurement-series.mjs";
import { requireEvidence, integer, sum, studyIdentity } from "./jev-study-common.mjs";
import { checkStudy } from "./jev-study-validation.mjs";

const { SPECS } = studyIdentity;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport["general_unchanged_path_parity"]} parity - Offline parity receipt.
 */
const validOfflineParity = (parity) =>
  parity.evidence_kind === "deterministic_offline_replay_not_live_quality" &&
  parity.network_calls === 0 &&
  parity.credential_reads === 0 &&
  parity.new_live_observations === 0;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport["general_unchanged_path_parity"]} parity - Offline parity receipt.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["provenance"]["source_sha256"]} source - Expected source digests.
 */
const validParity = (parity, source) =>
  parity?.schema === "jev-unchanged-path-parity-receipt-v1" &&
  matchesFlag(parity.passed, true) &&
  validOfflineParity(parity) &&
  sameSourceDigests(source.next_skill, parity.candidate_source_sha256) &&
  sameSourceDigests(source.baseline, parity.baseline_source_sha256);

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Audited report.
 */
const collectStudies = function collectStudies(report) {
  requireEvidence(
    report?.schema === "jev-next-skill-audited-report/v1" && report.profile === "next_skill",
    "unsupported report",
  );
  requireEvidence(
    matchesFlag(report.included_gates_passed, true) &&
      matchesFlag(report.final_qualification_passed, true),
    "final qualification incomplete",
  );
  requireEvidence(
    Array.isArray(report.studies) &&
      sameMembers(
        report.studies.map((study) => study.study_id),
        SPECS.map((spec) => spec.id),
      ),
    "require both confirmation cohorts and separate development smoke",
  );

  return SPECS.map((spec) => {
    const study = report.studies.find((entry) => entry.study_id === spec.id);
    requireEvidence(study !== undefined, `${spec.id}: missing study`);
    checkStudy(study, spec);

    return { spec, study };
  });
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Audited report.
 * @param {{ spec: (typeof import("./jev-study-common.mjs").studyIdentity.SPECS)[number], study: import("./jev-next-skill-contract.d.mts").NextSkillStudy }[]} studies - Validated study cohorts.
 */
const validateBinding = function validateBinding(report, studies) {
  const source = studies[0].study.provenance.source_sha256;
  const binding = studies[0].study.provenance.binding_sha256;
  requireEvidence(
    /^[a-f0-9]{64}$/u.test(binding) && report.binding_sha256 === binding,
    "predeclaration binding differs",
  );

  for (const { study } of studies) {
    requireEvidence(
      sameSourceDigests(source.next_skill, study.provenance.source_sha256.next_skill) &&
        sameSourceDigests(source.baseline, study.provenance.source_sha256.baseline) &&
        study.provenance.binding_sha256 === binding,
      "runtime changed between studies",
    );
  }

  return source;
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Audited report.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["provenance"]["source_sha256"]} source - Expected source digests.
 */
const validateParity = function validateParity(report, source) {
  const parity = report.general_unchanged_path_parity;
  requireEvidence(validParity(parity, source), "general-path parity missing or mismatched");

  /** @type {["initial_payload_checks" | "replay_observations" | "fixture_checks", number][]} */
  const counts = [
    ["initial_payload_checks", 116],
    ["replay_observations", 232],
    ["fixture_checks", 18],
  ];

  for (const [field, expected] of counts) {
    requireEvidence(
      parity[field]?.passed === expected && parity[field].total === expected,
      `${field}: incomplete general parity`,
    );
  }

  requireEvidence(
    parity.replayed_requests_per_implementation === 343 &&
      integer(parity.replay_observations.preserved_baseline_wrong) &&
      integer(parity.replay_observations.preserved_baseline_errors) &&
      parity.replay_observations.preserved_baseline_errors <=
        parity.replay_observations.preserved_baseline_wrong,
    "invalid retained general-path failures",
  );

  return parity;
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Audited report.
 * @param {{ spec: (typeof import("./jev-study-common.mjs").studyIdentity.SPECS)[number], study: import("./jev-next-skill-contract.d.mts").NextSkillStudy }[]} studies - Validated study cohorts.
 */
const validateCounting = function validateCounting(report, studies) {
  /** @type {(keyof import("./jev-next-skill-contract.d.mts").NextSkillReport["counting"])[]} */
  const fields = [
    "planned_executions",
    "completed_executions",
    "missing_executions",
    "recorded_api_attempts",
  ];

  for (const key of fields) {
    requireEvidence(
      report.counting?.[key] === sum(studies.map(({ study }) => study[key])),
      `${key}: counting mismatch`,
    );
  }
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Audited report.
 */
export const validateNextSkillReport = function validateNextSkillReport(report) {
  const studies = collectStudies(report);
  const source = validateBinding(report, studies);
  const [matched, hidden, development] = studies.map(({ study }) => study);
  const series = measurementSeries(hidden);
  requireEvidence(
    Date.parse(development.window.summary_written_at) <= Date.parse(matched.window.started_at) &&
      Date.parse(matched.window.summary_written_at) <= Date.parse(hidden.window.started_at),
    "confirmation order changed",
  );
  const parity = validateParity(report, source);
  validateCounting(report, studies);
  const revision = matched.provenance.hussi_revision;
  requireEvidence(
    /^[a-f0-9]{40}$/u.test(revision) && hidden.provenance.hussi_revision === revision,
    "Hussi source changed",
  );

  return { studies, source, matched, hidden, development, series, parity, revision };
};
