/**
 * Validate a normalized Native supplement while retaining every measured outcome.
 * Call nextSkillComparison(originalReport) before passing its hidden32 study.
 * This pure module performs no I/O, credential access, model calls or writes.
 */
import { expectedCases, nativeIdentity } from "./jev-native-cases.mjs";
import { validateNativeProtocol } from "./jev-native-protocol.mjs";
import { validateNativeObservations } from "./jev-native-outcomes.mjs";
import { summarizeNativeGroups, comparisonRows } from "./jev-native-summary.mjs";

const { STUDY } = nativeIdentity;

export const NATIVE_SCHEMA = "jev-native-next-skill-supplement/v1";

/**
 * Artifact shape:
 * {schema, comparison:{study_id,freeze/tasks/catalog_sha256,source_sha256},
 *  model:{requested,reasoning,resolved}, selection_profile,additional_work,
 *  measurement:{started_at,completed_at,separate_measurement_window,timing_scope,
 *    deadline_seconds,harness_retries,warmup,fallbacks,jev_api_calls},
 *  provenance:{freeze,adapter,schema,schedule,input_proof,raw_results,audit}_sha256,
 *  audit:{passed,source_equivalence,profile,argv,scoring,raw_events,process_cleanup},
 *  counting:{planned,completed,missing}, observations:[{case_id,rep,category,
 *    selector_ms,preparation_ms,model_turn_ms,status,selected_codes,allowed_codes,
 *    forbidden_codes,correct,error,timed_out,invariant_violations}],
 *  groups:{all,skill,none}}
 *
 * Scoring metadata is sanitized opaque codes, never query text or local paths.
 * Its relation to frozen labels must be established by the independent raw audit.
 */
/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 */
export const joinNativeNextSkill = function joinNativeNextSkill(native, study) {
  const pairs = expectedCases(study);
  const measurement = validateNativeProtocol(native, study, NATIVE_SCHEMA);
  validateNativeObservations(native.observations, pairs);
  const groups = summarizeNativeGroups(native);
  const rows = comparisonRows(study, groups);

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
    measurement,
    nativeGroups: groups,
    newCompletedExecutions: native.counting.completed,
    rows: rows.toSorted((a, b) => a.medianMs - b.medianMs),
  };
};
