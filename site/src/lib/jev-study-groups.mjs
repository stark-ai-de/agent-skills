import { median } from "./jev-next-skill-evidence.mjs";
import { requireEvidence, sum, studyIdentity } from "./jev-study-common.mjs";

const { OURS } = studyIdentity;

/**
 * @param {{ usage: import("./jev-next-skill-contract.d.mts").NextSkillStudy["groups"]["all"][string]["usage_coverage"], requests: number, expected: number, label: string }} context - Observed usage and required accounting.
 */
const checkUsage = function checkUsage({ usage, requests, expected, label }) {
  requireEvidence(
    usage?.completed_selections === expected &&
      usage.fully_reported_selections === expected &&
      usage.selections_with_missing_usage === 0 &&
      usage.requests_missing_usage === 0 &&
      usage.request_count === requests &&
      usage.requests_with_usage === requests,
    `${label}: incomplete provider usage`,
  );
};

/**
 * @param {{ group: import("./jev-next-skill-contract.d.mts").NextSkillStudy["groups"]["all"][string], tokens: number[], latency: number[], expected: number, label: string }} context - Observed metrics and required accounting.
 */
const checkMetrics = function checkMetrics({ group, tokens, latency, expected, label }) {
  const metric = group.input_tokens_per_fully_reported_selection;
  requireEvidence(
    metric?.n === expected &&
      metric.median === median(tokens) &&
      metric.total === sum(tokens) &&
      group.input_tokens_for_all_completed_selections === metric.total &&
      group.input_tokens_for_all_scheduled_selections === metric.total,
    `${label}: token metrics differ from observations`,
  );
  requireEvidence(
    group.selection_latency_ms?.n === expected &&
      group.selection_latency_ms.median === median(latency),
    `${label}: latency differs from observations`,
  );
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number][]} rows - Observed selections.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["groups"]["all"][string]} group - Recorded group summary.
 * @param {number} expected - Required observation count.
 */
const completeGroup = (rows, group, expected) =>
  rows.length === expected &&
  group?.n === expected &&
  group.completed === expected &&
  group.missing === 0;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Selection evidence.
 * @param {"all" | "skill" | "none"} category - Evidence category.
 * @param {string} arm - Candidate ID.
 * @param {number} expected - Expected observation count.
 */
export const checkGroup = function checkGroup(study, category, arm, expected) {
  const rows = study.observations.filter(
    (row) => row.arm === arm && (category === "all" || row.category === category),
  );

  const group = study.groups[category]?.[arm];
  const label = `${study.study_id}/${category}/${arm}`;
  requireEvidence(completeGroup(rows, group, expected), `${label}: incomplete observations`);
  const correct = rows.filter((row) => row.correct).length;
  const errors = rows.filter((row) => row.error !== null).length;
  requireEvidence(
    group.correct === correct && group.errors === errors && correct + errors <= expected,
    `${label}: outcome accounting differs`,
  );
  const tokens = rows.map((row) => row.input_tokens);
  const latency = rows.map((row) => row.selector_ms);
  const usage = group.usage_coverage;
  const requests = sum(rows.map((row) => row.request_count));
  checkUsage({ usage, requests, expected, label });
  checkMetrics({ group, tokens, latency, expected, label });

  if (arm === OURS) {
    requireEvidence(
      correct === expected && errors === 0,
      `${label}: candidate quality floor failed`,
    );
  }

  return group;
};
