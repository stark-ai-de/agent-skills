import { requireEvidence, sum, studyIdentity } from "./jev-study-common.mjs";

const { OURS } = studyIdentity;

const median = (values) => {
  const sorted = [...values].toSorted((left, right) => left - right);
  const center = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
};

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

const completeGroup = (rows, group, expected) =>
  rows.length === expected &&
  group?.n === expected &&
  group.completed === expected &&
  group.missing === 0;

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
