import { matchesFlag } from "./jev-next-skill-evidence.mjs";
/** @typedef {typeof import("../../../skill-evals/jev-capability-advisor/benchmarks/native-luna-low-dev9-2026-09-25.json")} Dev9Evidence */

import { requireEvidence, isString, isBoolean } from "./jev-dev9-contract.mjs";

// Crosswalk reconstructed from the retained Dev9 task requirements and catalog.
// The drawio aliases share one catalog skill identity and therefore one chart.
/** @type {Readonly<Record<string, string | undefined>>} */
const DEV9_TARGET_SKILL_BY_CASE = Object.freeze({
  "nextdev-h008": "cli-creator",
  "nextdev-stressv5c001": "plugin-creator",
  "nextdev-stressv5c002": "drawio-diagrams",
  "nextdev-stressv5c003": "higgsfield-product-photoshoot",
  "nextdev-stressv5c004": "vercel:ncc",
  "nextdev-stressv5c005": "ads-manager:ads-manager-insights",
  "nextdev-stressv5c006": "vercel:geist",
  "nextdev-stressv5c008": "security-best-practices",
});

/**
 * @param {Dev9Evidence["observations"][number]} row - Recorded Dev9 observation.
 */
const validOutcome = (row) =>
  row.rep === 0 &&
  ["skill", "none"].includes(row.category) &&
  ["next_skill", "none", "clarify"].includes(row.status) &&
  isBoolean(row.correct) &&
  matchesFlag(row.attempted, true) &&
  matchesFlag(row.model_turn_completed, true) &&
  row.error === null;

/**
 * @param {Dev9Evidence["observations"][number]} row - Recorded Dev9 observation.
 */
const validUsage = (row) =>
  Number.isSafeInteger(row.input_tokens) &&
  row.input_tokens >= 0 &&
  Number.isSafeInteger(row.output_tokens) &&
  row.output_tokens >= 0 &&
  Number.isFinite(row.model_turn_ms) &&
  row.model_turn_ms > 0;

/**
 * @param {Dev9Evidence} evidence - Audited Dev9 evidence.
 */
export const validateDev9Rows = function validateDev9Rows(evidence) {
  const rows = evidence.observations;
  requireEvidence(Array.isArray(rows) && rows.length === 9, "expected nine observation rows");
  /** @type {Set<string>} */
  const caseIds = new Set();

  for (const row of rows) {
    requireEvidence(
      isString(row.case_id) && row.case_id.length > 0 && !caseIds.has(row.case_id),
      "duplicate or empty task id",
    );
    caseIds.add(row.case_id);
    requireEvidence(validOutcome(row) && validUsage(row), `malformed observation: ${row.case_id}`);
  }

  return rows;
};

/**
 * @param {Dev9Evidence["observations"][number][]} skills - Validated skill observations.
 */
export const mapDev9Skills = function mapDev9Skills(skills) {
  const skillResults = skills.map((row) => {
    const skillName = DEV9_TARGET_SKILL_BY_CASE[row.case_id];
    requireEvidence(isString(skillName), `skill target is missing for ${row.case_id}`);

    return {
      caseId: row.case_id,
      skillName,
      correct: row.correct,
      correctObservations: row.correct ? 1 : 0,
      observations: 1,
      accuracyPercent: row.correct ? 100 : 0,
      modelTurnMs: row.model_turn_ms,
      inputTokens: row.input_tokens,
    };
  });

  requireEvidence(
    skillResults.length === Object.keys(DEV9_TARGET_SKILL_BY_CASE).length &&
      new Set(skillResults.map((row) => row.skillName)).size === skillResults.length,
    "skill target mapping does not exactly cover the unique Dev9 skills",
  );

  return skillResults;
};
