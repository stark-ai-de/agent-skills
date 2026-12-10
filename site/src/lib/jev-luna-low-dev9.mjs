/** @typedef {typeof import("../../../skill-evals/jev-capability-advisor/benchmarks/native-luna-low-dev9-2026-09-25.json")} Dev9Evidence */

import { requireEvidence, isObject } from "./jev-dev9-contract.mjs";
import { validateDev9Envelope } from "./jev-dev9-envelope.mjs";
import { validateDev9Rows, mapDev9Skills } from "./jev-dev9-rows.mjs";

import { median } from "./jev-next-skill-evidence.mjs";

/**
 * @param {Dev9Evidence["observations"][number][]} rows - Validated audited observations.
 */
const group = (rows) => ({
  n: rows.length,
  correct: rows.filter((row) => row.correct).length,
  accuracy: rows.filter((row) => row.correct).length / rows.length,
});

/**
 * @param {Record<string, number> | undefined} actual - Reported summary.
 * @param {Record<string, number>} expected - Recomputed metrics.
 * @param {string} path - Summary field.
 */
const requireSameMetric = (actual, expected, path) => {
  requireEvidence(actual !== undefined && isObject(actual), `${path}: missing summary`);

  for (const [key, value] of Object.entries(expected)) {
    requireEvidence(actual[key] === value, `${path}.${key}: differs from observations`);
  }
};

/**
 * @param {Dev9Evidence["observations"][number][]} rows - All recorded observations.
 * @param {Dev9Evidence["observations"][number][]} skills - Skill observations.
 * @param {Dev9Evidence["observations"][number][]} noMatch - NONE observations.
 */
const summarizeRows = function summarizeRows(rows, skills, noMatch) {
  return {
    all: group(rows),
    skill: group(skills),
    none: group(noMatch),
    errors: rows.filter((row) => row.error !== null).length,
    model_turn_ms: {
      n: rows.length,
      median: median(rows.map((row) => row.model_turn_ms)),
      p95_nearest_rank: rows.map((row) => row.model_turn_ms).toSorted((a, b) => a - b)[
        Math.ceil(0.95 * rows.length) - 1
      ],
    },
    all_input_tokens: {
      n: rows.length,
      missing: 0,
      total: rows.reduce((total, row) => total + row.input_tokens, 0),
      median: median(rows.map((row) => row.input_tokens)),
    },
    skill_input_tokens: {
      n: skills.length,
      missing: 0,
      total: skills.reduce((total, row) => total + row.input_tokens, 0),
      median: median(skills.map((row) => row.input_tokens)),
    },
  };
};

/**
 * @param {ReturnType<typeof summarizeRows>} summary - Recomputed metrics.
 * @param {Dev9Evidence["quality_gate"]} gate - Recorded qualification gate.
 */
const gateMatches = (summary, gate) =>
  summary.all.correct === gate.actual_correct &&
  summary.all.correct < gate.required_correct &&
  summary.all.n === gate.required_correct;

/**
 * @param {Dev9Evidence} evidence - Audited Dev9 evidence.
 * @param {ReturnType<typeof summarizeRows>} summary - Recomputed metrics.
 */
const validateDev9Summary = function validateDev9Summary(evidence, summary) {
  requireSameMetric(evidence.summary?.all, summary.all, "all");
  requireSameMetric(evidence.summary?.skill, summary.skill, "skill");
  requireSameMetric(evidence.summary?.none, summary.none, "none");
  requireEvidence(
    evidence.summary?.errors === summary.errors,
    "error count differs from observations",
  );

  /** @type {("model_turn_ms" | "all_input_tokens" | "skill_input_tokens")[]} */
  const metricKeys = ["model_turn_ms", "all_input_tokens", "skill_input_tokens"];

  for (const key of metricKeys) {
    requireSameMetric(evidence.summary?.[key], summary[key], key);
  }

  requireEvidence(
    gateMatches(summary, evidence.quality_gate),
    "quality gate does not match the audited observations",
  );
};

/** Validate the public, sanitized copy of the independently audited Dev9 rows. */
/**
 * @param {Dev9Evidence} evidence - Public sanitized copy of independently audited Dev9 rows.
 */
export const summarizeNativeDev9 = function summarizeNativeDev9(evidence) {
  validateDev9Envelope(evidence);
  const rows = validateDev9Rows(evidence);
  const skills = rows.filter((row) => row.category === "skill");
  const noMatch = rows.filter((row) => row.category === "none");

  const skillResults = mapDev9Skills(skills);

  const summary = summarizeRows(rows, skills, noMatch);

  validateDev9Summary(evidence, summary);

  return { ...summary, skillResults };
};
