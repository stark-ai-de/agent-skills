import { fail, members } from "./jev-native-cases.mjs";

const median = (values) => {
  const a = [...values].toSorted((x, y) => x - y);
  const middle = Math.floor(a.length / 2);

  return a.length % 2 ? a[middle] : (a[middle - 1] + a[middle]) / 2;
};

const p95 = (values) => [...values].toSorted((x, y) => x - y)[Math.ceil(values.length * 0.95) - 1];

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

export const summarizeNativeGroups = function summarizeNativeGroups(native) {
  const groups = {};
  fail(
    members(Object.keys(native.groups ?? {}), ["all", "skill", "none"]),
    "missing Native groups",
  );

  for (const category of ["all", "skill", "none"]) {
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
