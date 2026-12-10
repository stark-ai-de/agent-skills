import { sameMembers } from "./jev-next-skill-evidence.mjs";
import Ajv2020 from "ajv/dist/2020.js";
import { requireEvidence, integer, sum, studyIdentity } from "./jev-study-common.mjs";

const { OURS, MODEL } = studyIdentity;
const ajv = new Ajv2020();
const isString = ajv.compile({ type: "string" });
const isBoolean = ajv.compile({ type: "boolean" });

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number]} row - Recorded observation.
 * @param {(typeof studyIdentity.SPECS)[number]} spec - Required study cohort.
 */
const validIdentity = (row, spec) =>
  spec.arms.includes(row.arm) &&
  ["skill", "none"].includes(row.category) &&
  integer(row.rep) &&
  row.rep < spec.repetitions &&
  isString(row.case_id) &&
  row.case_id.length > 0;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number]} row - Recorded observation.
 */
const validOutcome = (row) => isBoolean(row.correct) && (row.error === null || isString(row.error));

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number]} row - Recorded observation.
 */
const validUsage = (row) =>
  integer(row.input_tokens) &&
  Number.isFinite(row.selector_ms) &&
  row.selector_ms > 0 &&
  integer(row.request_count) &&
  row.request_count <= 1 &&
  row.requests_missing_usage === 0 &&
  row.requests_with_usage === row.request_count &&
  row.reported_input_tokens_partial_sum === row.input_tokens;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number]} row - Recorded observation.
 */
const validCandidate = (row) =>
  row.error === null &&
  row.correct &&
  row.status === (row.category === "skill" ? "next_skill" : "none") &&
  row.mode === (row.category === "skill" ? "NEXT_SKILL" : "NONE");

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number]} row - Recorded observation.
 * @param {(typeof studyIdentity.SPECS)[number]} spec - Required study cohort.
 * @param {Map<string, {category: string, arms: string[]}>} pairs - Task and repetition pair coverage.
 */
const checkRow = function checkRow(row, spec, pairs) {
  requireEvidence(
    validIdentity(row, spec) && validOutcome(row) && validUsage(row),
    `${spec.id}: malformed or unknown observation usage`,
  );

  if (row.arm === OURS) {
    requireEvidence(validCandidate(row), `${spec.id}: wrong next-skill outcome`);
  }

  const key = `${row.case_id}:${row.rep}`;
  const pair = pairs.get(key) ?? { category: row.category, arms: [] };
  requireEvidence(
    pair.category === row.category && !pair.arms.includes(row.arm),
    `${spec.id}: duplicated or unpaired row`,
  );
  pair.arms.push(row.arm);
  pairs.set(key, pair);
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Selection evidence.
 * @param {(typeof studyIdentity.SPECS)[number]} spec - Required study cohort.
 */
const validatePairs = function validatePairs(study, spec) {
  /** @type {Map<string, {category: string, arms: string[]}>} */
  const pairs = new Map();

  for (const row of study.observations) {
    checkRow(row, spec, pairs);
  }

  requireEvidence(
    [...pairs.values()].every((pair) => sameMembers(pair.arms, spec.arms)),
    `${spec.id}: unmatched task pairs`,
  );
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Selection evidence.
 * @param {(typeof studyIdentity.SPECS)[number]} spec - Required study cohort.
 */
const validateCases = function validateCases(study, spec) {
  /** @type {Map<string, {category: string, repetitions: Set<number>}>} */
  const cases = new Map();

  for (const row of study.observations.filter((observation) => observation.arm === OURS)) {
    const entry = cases.get(row.case_id) ?? { category: row.category, repetitions: new Set() };
    requireEvidence(entry.category === row.category, `${spec.id}: task category changed`);
    entry.repetitions.add(row.rep);
    cases.set(row.case_id, entry);
  }

  requireEvidence(
    cases.size === (spec.skill + spec.none) / spec.repetitions &&
      [...cases.values()].every((entry) => entry.repetitions.size === spec.repetitions),
    `${spec.id}: missing task repetition`,
  );
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Selection evidence.
 * @param {(typeof studyIdentity.SPECS)[number]} spec - Required study cohort.
 */
export const validateStudyObservations = function validateStudyObservations(study, spec) {
  validatePairs(study, spec);
  validateCases(study, spec);
  requireEvidence(
    Date.parse(study.window.started_at) <= Date.parse(study.window.summary_written_at),
    `${spec.id}: invalid measurement window`,
  );
  const calls = sum(study.observations.map((row) => row.request_count));
  requireEvidence(
    study.recorded_api_attempts === calls && study.response_reported_models[MODEL] === calls,
    `${spec.id}: API/model accounting differs`,
  );
};
