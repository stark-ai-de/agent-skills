import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { compareRuntimeSources, inspectRuntimeSources } from "../src/lib/jev-runtime-evidence.mjs";
import { fileURLToPath } from "node:url";
import { nextSkillComparison } from "../src/lib/jev-next-skill-benchmarks.mjs";

const reportPath =
  process.argv[2] ??
  new URL(
    "../../skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-24.json",
    import.meta.url,
  );

export const report = JSON.parse(readFileSync(reportPath, "utf-8"));
const comparison = nextSkillComparison(report);

const runtimeDirectory =
  process.argv[3] ??
  fileURLToPath(
    new URL("../../skills/skill-maintenance/jev-capability-advisor/scripts/", import.meta.url),
  );

assert.deepEqual(
  Object.keys(comparison.source).toSorted(),
  [
    "decision_cache.py",
    "https_transport.py",
    "index_cache.py",
    "jev_advisor.py",
    "jev_session.py",
    "retrieval.py",
    "routing_metadata.py",
  ],
  "Bind every qualified runtime module, and accept no arbitrary source path",
);
// The report is immutable dated evidence. Detect and disclose runtime drift instead of
// replacing its hashes or treating a new implementation as already benchmarked.

const runtime = inspectRuntimeSources(
  comparison.source,
  runtimeDirectory,
  comparison.measuredRevision,
);

assert.ok([true, false].includes(runtime.matchesCurrentRuntime));

assert.ok(runtime.measuredSourceUrl.includes(runtime.measuredRevision));

const matching = compareRuntimeSources(comparison.source, comparison.source);

assert.equal(matching.matchesCurrentRuntime, true);

assert.deepEqual(matching.changedFiles, []);

assert.match(matching.disclosure, /All seven current runtime files match/u);

const changed = { ...comparison.source, "jev_advisor.py": "0".repeat(64) };
const drifted = compareRuntimeSources(comparison.source, changed);

assert.equal(drifted.matchesCurrentRuntime, false);

assert.deepEqual(drifted.changedFiles, ["jev_advisor.py"]);

assert.match(drifted.disclosure, /jev_advisor\.py.*not been live rebenchmarked/u);

assert.match(drifted.disclosure, /do not qualify the changed runtime/u);

assert.throws(() => compareRuntimeSources(comparison.source, {}), /all seven/u);

assert.throws(
  () => compareRuntimeSources(comparison.source, { ...changed, "extra.py": "0".repeat(64) }),
  /all seven/u,
);

assert.equal(comparison.cohorts.length, 2);

assert.equal(comparison.confirmationExecutions, 480);

assert.equal(comparison.developmentExecutions, 9);

assert.equal(comparison.completedExecutions, 489);

assert.deepEqual(
  comparison.cohorts.map((cohort) => cohort.skillObservations),
  [80, 48],
);

assert.deepEqual(
  comparison.cohorts.map((cohort) => cohort.noneObservations),
  [16, 16],
);

assert.deepEqual(
  comparison.cohorts[0].rows.map((row) => row.id),
  ["jev_next_skill", "hussi_original", "hussi_session_control"],
);

for (const cohort of comparison.cohorts) {
  assert.equal(cohort.rows.length, 3);
  assert.equal(cohort.rows[0].skillCorrect, cohort.skillObservations);
  assert.equal(cohort.rows[0].noneCorrect, cohort.noneObservations);
  assert.equal(
    cohort.reductionVsPublished,
    (1 - cohort.rows[0].totalInputTokens / cohort.rows[1].totalInputTokens) * 100,
  );
  assert.equal(
    cohort.reductionVsControl,
    (1 - cohort.rows[0].totalInputTokens / cohort.rows[2].totalInputTokens) * 100,
  );
  assert.equal(
    cohort.pooledControlFaster,
    cohort.rows[2].medianLatencyMs < cohort.rows[0].medianLatencyMs,
  );
  assert.equal(cohort.rows[2].experiment, true);
}

assert.equal(comparison.parity.replays, 232);

assert.equal(
  comparison.parity.preservedWrong,
  report.general_unchanged_path_parity.replay_observations.preserved_baseline_wrong,
);

assert.ok(comparison.knownInheritedLimitation, "Keep the retained alias limitation visible");

const readme = readFileSync(
  new URL("../../docs/skills/jev-capability-advisor/benchmarks/README.md", import.meta.url),
  "utf-8",
);

const normalizedReadme = readme.replaceAll(/\s+/gu, " ");
const number = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

const currentReport = JSON.parse(
  readFileSync(
    new URL(
      "../../skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-25.json",
      import.meta.url,
    ),
    "utf-8",
  ),
);

const currentComparison = nextSkillComparison(currentReport);

assert.equal(currentComparison.measuredRevision, "095de174e8eb345b27a726631c6a2215168958df");

assert.equal(comparison.measuredRevision, "a4a8512dd8ebb55abb26650e08af38f301cea064");

assert.equal(currentComparison.previouslyExposed, true);

assert.equal(currentComparison.knownInheritedLimitation, null);

assert.equal(currentReport.supplementary_offline_evidence.current_release_suite.tests_run, 178);

assert.equal(currentReport.counting.completed_executions, 489);

assert.equal(currentComparison.cohorts[1].rows[1].errors, 1);

assert.equal(currentComparison.cohorts[1].rows[1].skillCorrect, 45);

const mixedSources = structuredClone(currentReport);

mixedSources.studies.find(
  (s) => s.study_id === "next-skill-hidden32",
).provenance.source_sha256.next_skill = comparison.source;

assert.throws(() => nextSkillComparison(mixedSources), /runtime changed between studies/u);

const unregistered = structuredClone(currentReport);

unregistered.studies.find((s) => s.study_id === "next-skill-hidden32").provenance.freeze_sha256 =
  "0".repeat(64);

assert.throws(() => nextSkillComparison(unregistered), /unreviewed freeze/u);

for (const cohort of currentComparison.cohorts) {
  assert.ok(readme.includes(`### ${cohort.label}`));
  assert.ok(
    readme.includes(
      `**${cohort.reductionVsPublished.toFixed(1)}% less total skill-selection input**`,
    ),
  );

  for (const row of cohort.rows) {
    const label = row.label + (row.experiment ? " (experiment)" : "");
    const expected = `| ${label} | ${number(row.medianInputTokens)} | ${number(row.totalInputTokens)} | ${row.skillCorrect}/${row.skillObservations} | ${row.noneCorrect}/${row.noneObservations} | ${(row.medianLatencyMs / 1000).toFixed(3)} s | ${row.errors} |`;
    assert.ok(
      normalizedReadme.includes(expected),
      `README row differs from shared evidence: ${cohort.id}/${row.id}`,
    );
  }
}

for (const scope of [
  "provider-reported input tokens",
  "remaining work explicitly unassessed",
  "pooled control remains slightly faster",
  "107 observations left unexecuted",
  "173 main contract tests passed",
]) {
  assert.ok(readme.includes(scope), `Missing README scope: ${scope}`);
}

const developmentBytes = readFileSync(
  new URL(
    "../../skill-evals/jev-capability-advisor/benchmarks/optimization-development-2026-09-24.json",
    import.meta.url,
  ),
);

const development = JSON.parse(developmentBytes);

assert.equal(
  createHash("sha256").update(developmentBytes).digest("hex"),
  report.historical_campaign.ledger_sha256,
);

for (const field of [
  "completed_executions",
  "recorded_api_attempts",
  "missing_planned_executions",
]) {
  assert.equal(development.campaign[field], report.historical_campaign[field]);
}

assert.equal(report.historical_campaign.diagnostic_calls_separate, 2);

assert.equal(report.historical_campaign.missing_planned_executions, 107);
