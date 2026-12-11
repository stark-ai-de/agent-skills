import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { joinNativeNextSkill } from "../src/lib/jev-native-next-skill.mjs";
import { promoComparison, unmeasuredSelectorCandidates } from "../src/lib/jev-promo-comparison.mjs";
import { hussi, ours } from "./jev-promo-product-cases.mjs";
import { report } from "./jev-promo-native-fixtures.mjs";

// Retained September 25 evidence uses genuine observations, never this file's fixture.
const currentReport = JSON.parse(
  readFileSync(
    new URL(
      "../../skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-25.json",
      import.meta.url,
    ),
    "utf-8",
  ),
);

const nativeReceipt = JSON.parse(
  readFileSync(
    new URL(
      "../../skill-evals/jev-capability-advisor/benchmarks/native-next-skill-2026-09-25.json",
      import.meta.url,
    ),
    "utf-8",
  ),
);

const { inspectRuntimeSources } = await import("../src/lib/jev-runtime-evidence.mjs");
const historicalComparison = promoComparison(currentReport, nativeReceipt);

const actual = {
  ...historicalComparison,
  runtime: inspectRuntimeSources(
    currentReport.studies.find((entry) => entry.study_id === "next-skill-hidden32").provenance
      .source_sha256.next_skill,
    undefined,
    historicalComparison.measuredRevision,
  ),
};

assert.ok(!("totalRuns" in actual));

assert.equal(actual.rows.length, 2);

assert.equal(actual.displayedObservations, 128);

assert.deepEqual(
  actual.rows.map((row) => row.id),
  ["jev_session", "native"],
);

assert.deepEqual(
  actual.excludedRows.map((row) => row.id),
  ["hussi_original"],
);

assert.ok(actual.rows.every((row) => row.speedQualified));

assert.equal(actual.allRows.length, 4);

assert.ok(actual.runtime.disclosure.length > 0);

assert.equal(actual.completedNativeExecutions, 64);

assert.equal(
  actual.nativeCachedTurns,
  nativeReceipt.observations.filter((row) => row.usage.cached_input_tokens > 0).length,
);

assert.equal(actual.nativeCachedTurns, 45);

assert.equal(actual.rows.find((row) => row.id === "native").medianSeconds, 3.091701245495642);

assert.equal(actual.rows.find((row) => row.id === "jev_session").factor.toFixed(2), "6.42");

assert.equal(actual.hussiFactor, null, "A retained comparator timeout cannot become a speed claim");

const timedOutHussi = actual.allRows.find((row) => row.id === "hussi_original");

assert.equal(timedOutHussi.factor, null);

assert.equal(timedOutHussi.correct, 45);

assert.equal(timedOutHussi.errorLabel, "1 timeout");

assert.equal(timedOutHussi.speedLabel, "Speed factor withheld");

assert.match(timedOutHussi.info, /2 abstentions and 1 timeout/u);

assert.equal(actual.runtime.measuredRevision, "095de174e8eb345b27a726631c6a2215168958df");

assert.equal(
  actual.evidencePath,
  "skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-25.json",
);

assert.equal(actual.previouslyExposed, true);

assert.equal(
  nativeReceipt.provenance.raw_results_sha256,
  "974a199354e8a2db38b775ce8ff90330736502d1bf19a63ed962b41f9ec95adf",
);

assert.equal(nativeReceipt.groups.skill.p95_ms, 5916.691621998325);

assert.equal(nativeReceipt.source_export_groups.skill.timing.selector_ms.p95_ms, 5916.692);

const historicalNative = JSON.parse(
  readFileSync(
    new URL(
      "../../skill-evals/jev-capability-advisor/benchmarks/native-next-skill-2026-09-24.json",
      import.meta.url,
    ),
    "utf-8",
  ),
);

assert.equal(
  promoComparison(report, historicalNative)
    .rows.find((r) => r.id === "jev_session")
    .factor.toFixed(2),
  "6.40",
);

assert.throws(() => promoComparison(report, nativeReceipt), /Native freeze_sha256 mismatch/u);

assert.throws(
  () => promoComparison(currentReport, historicalNative),
  /Native freeze_sha256 mismatch/u,
);

assert.equal(
  joinNativeNextSkill(
    nativeReceipt,
    currentReport.studies.find((s) => s.study_id === "next-skill-hidden32"),
  ).rows.find((r) => r.id === "hussi_original").factor,
  null,
);

const wrongQuantile = structuredClone(nativeReceipt);

wrongQuantile.statistics.p95 = "linear_interpolation";

assert.throws(() => promoComparison(currentReport, wrongQuantile), /percentile convention/u);

const readme = readFileSync(
  new URL("../../docs/skills/jev-capability-advisor/benchmarks/README.md", import.meta.url),
  "utf-8",
);

const [, historicalReadme] = readme.split("## Historical release recheck — 2026-09-25\n");
const [currentReadme] = historicalReadme.split("\n## Product features");

const productReadme = readme
  .split("## Product features and measured selection\n")[1]
  .split("\n## Next-skill input efficiency")[0]
  .replaceAll(/\s+/gu, " ");

for (let index = 0; index < ours.features.length; index += 1) {
  const left = ours.features[index];
  const right = hussi.features[index];
  assert.ok(
    productReadme.includes(
      `| ${left.label} | ✓ ${left.value} | ${right.status === "supported" ? "✓" : "✕"} ${right.value} |`,
    ),
    `Product README differs: ${left.label}`,
  );
}

const formatFactor = (row) => {
  if (row.id === "native") {
    return "Baseline";
  }

  return row.factor === null ? "Withheld (timeout)" : `${row.factor.toFixed(2)}×`;
};

for (const row of actual.allRows) {
  const expected = `| ${row.label}${row.experimental ? " (internal, unpublished)" : ""} | ${row.medianSeconds.toFixed(6)} s | ${row.p95Seconds.toFixed(6)} s | ${formatFactor(row)} | ${row.correct}/${row.observations} | ${row.noneCorrect}/${row.noneObservations} | ${row.errors} |`;
  assert.ok(
    currentReadme.replaceAll(/\s+/gu, " ").includes(expected),
    `Current README row differs: ${row.id}`,
  );
}

for (const value of [
  actual.nativeModel,
  `reasoning ${actual.nativeReasoning}`,
  actual.nativeWindow.started_at,
  actual.nativeWindow.summary_written_at,
  actual.jevWindow.started_at,
  `${actual.rows.find((r) => r.id === "jev_session").factor.toFixed(2)}×`,
]) {
  assert.ok(currentReadme.includes(value), `README missing current value: ${value}`);
}

assert.ok(!/80\/80|9\.54/u.test(currentReadme));

assert.ok(!/\/home\/|\/tmp\/|servrox|Bearer /u.test(JSON.stringify(nativeReceipt)));

console.log(
  "Actual Native import: full-precision factors, 48/16 cohorts, quantile provenance, runtime disclosure and README parity passed.",
);

// Discovery candidates cannot acquire fabricated timing bars or Native factors.
assert.deepEqual(
  unmeasuredSelectorCandidates.map((row) => row.label),
  ["skill-picker", "jev-skill-suggester", "SkillRanker", "skill-router (Lomesh)"],
);

for (const candidate of unmeasuredSelectorCandidates) {
  assert.match(candidate.sourceUrl, /^https:\/\/github\.com\/[^/]+\/[^/]+$/u);
  assert.equal(candidate.medianSeconds, undefined);
  assert.equal(candidate.factor, undefined);
}

console.log(
  "Chart eligibility: failed Hussi timing excluded, complete evidence retained, candidates unmeasured.",
);
