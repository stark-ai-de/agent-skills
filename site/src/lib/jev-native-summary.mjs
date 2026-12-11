import { fail } from "./jev-native-cases.mjs";

import { CATEGORIES, median, sameMembers } from "./jev-next-skill-evidence.mjs";

/**
 * @param {number[]} values - Validated observations.
 */
const p95 = (values) => [...values].toSorted((x, y) => x - y)[Math.ceil(values.length * 0.95) - 1];

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation[]} rows - Validated Native observations.
 */
const summarize = function summarize(rows) {
  const times = rows.map((row) => row.selector_ms);

  return {
    n: rows.length,
    completed: rows.length,
    missing: 0,
    correct: rows.filter((row) => row.correct).length,
    errors: rows.filter((row) => row.error !== null).length,
    timeouts: rows.filter((row) => row.timed_out).length,
    timed_observations: times.length,
    missing_timing: 0,
    median_ms: median(times),
    p95_ms: p95(times),
  };
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} native - Audited Native supplement.
 */
export const summarizeNativeGroups = function summarizeNativeGroups(native) {
  /** @type {Record<string, ReturnType<typeof summarize>>} */
  const groups = {};
  fail(sameMembers(Object.keys(native.groups ?? {}), CATEGORIES), "missing Native groups");

  for (const category of CATEGORIES) {
    groups[category] = summarize(
      native.observations.filter((row) => category === "all" || row.category === category),
    );

    for (const [field, expected] of Object.entries(groups[category])) {
      fail(
        native.groups[category]?.[field] === expected,
        `${category}/${field} differs from all observations`,
      );
    }
  }

  return groups;
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified hidden32 cohort.
 * @param {ReturnType<typeof summarizeNativeGroups>} groups - Recomputed Native group metrics.
 */
export const comparisonRows = function comparisonRows(study, groups) {
  const nativeMedianMs = groups.skill.median_ms;

  const rows = ["jev_next_skill", "hussi_original", "hussi_session_control"].map((id) => {
    const skill = study.groups.skill[id];
    const none = study.groups.none[id];
    const medianMs = skill.selection_latency_ms.median;

    return {
      id,
      medianMs,
      factor: skill.errors === 0 && groups.skill.errors === 0 ? nativeMedianMs / medianMs : null,
      correct: skill.correct,
      n: skill.n,
      noneCorrect: none.correct,
      noneN: none.n,
      errors: study.groups.all[id].errors,
    };
  });

  rows.push({
    id: "native",
    medianMs: nativeMedianMs,
    factor: null,
    correct: groups.skill.correct,
    n: groups.skill.n,
    noneCorrect: groups.none.correct,
    noneN: groups.none.n,
    errors: groups.all.errors,
  });

  return rows;
};
