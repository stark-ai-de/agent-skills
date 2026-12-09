import { requireEvidence, sameMembers, studyIdentity } from "./jev-study-common.mjs";
import { checkGroup } from "./jev-study-groups.mjs";
import { validateStudyObservations } from "./jev-study-observations.mjs";

const { OURS, HUSSI, CATALOG_SHA, MODEL } = studyIdentity;

const validGate = (gate, development) =>
  gate.kind === (development ? "development_smoke_only" : "confirmation_token_and_quality") &&
  gate.quality_floor_passed === true &&
  gate.all_usage_known === true;

const validCohort = (study, development) =>
  study.role === (development ? "development" : "confirmation") &&
  study.comparison_valid === true &&
  study.gate?.passed === true &&
  validGate(study.gate, development) &&
  study.all_recorded_invariants_passed === true &&
  study.halt_reason === null;

const validSchedule = (study, expected) =>
  study.planned_executions === expected &&
  study.completed_executions === expected &&
  study.missing_executions === 0 &&
  study.observations?.length === expected;

const checkConfiguration = function checkConfiguration(study, spec) {
  const expected = (spec.skill + spec.none) * spec.arms.length;
  const development = spec.arms.length === 1;
  requireEvidence(validCohort(study, development), `${spec.id}: unqualified cohort`);
  requireEvidence(validSchedule(study, expected), `${spec.id}: incomplete schedule`);
  requireEvidence(
    sameMembers(Object.keys(study.groups), ["all", "skill", "none"]) &&
      ["all", "skill", "none"].every((category) =>
        sameMembers(Object.keys(study.groups[category]), spec.arms),
      ),
    `${spec.id}: wrong categories or variants`,
  );
  requireEvidence(
    study.requested_model === MODEL &&
      sameMembers(Object.keys(study.response_reported_models), [MODEL]),
    `${spec.id}: model changed`,
  );
  requireEvidence(
    sameMembers(Object.keys(study.arm_selection_profile), spec.arms) &&
      sameMembers(Object.keys(study.arm_request_caps), spec.arms) &&
      spec.arms.every(
        (arm) =>
          study.arm_request_caps[arm] === 1 &&
          study.arm_selection_profile[arm] === (arm === OURS ? "next_skill" : "upstream_chooser"),
      ),
    `${spec.id}: profile changed`,
  );
  requireEvidence(
    study.catalog_records === 132 && study.provenance.catalog_sha256 === CATALOG_SHA,
    `${spec.id}: catalog changed`,
  );
};

const checkWins = function checkWins(study, spec) {
  const wins = study.gate.median_and_total_token_wins;
  requireEvidence(
    sameMembers(
      Object.keys(wins),
      ["skill", "all"].flatMap((category) => HUSSI.map((arm) => `${category}__vs__${arm}`)),
    ),
    `${spec.id}: missing primary KPI gates`,
  );

  for (const category of ["skill", "all"]) {
    for (const arm of HUSSI) {
      const ours = study.groups[category][OURS].input_tokens_per_fully_reported_selection;
      const other = study.groups[category][arm].input_tokens_per_fully_reported_selection;
      requireEvidence(
        wins[`${category}__vs__${arm}`] === true &&
          ours.median < other.median &&
          ours.total < other.total,
        `${spec.id}/${category}/${arm}: no median and total token win`,
      );
    }
  }
};

export const checkStudy = function checkStudy(study, spec) {
  checkConfiguration(study, spec);
  validateStudyObservations(study, spec);

  for (const category of ["all", "skill", "none"]) {
    for (const arm of spec.arms) {
      checkGroup(
        study,
        category,
        arm,
        category === "all" ? spec.skill + spec.none : spec[category],
      );
    }
  }

  if (spec.arms.length !== 1) {
    checkWins(study, spec);
  }
};
