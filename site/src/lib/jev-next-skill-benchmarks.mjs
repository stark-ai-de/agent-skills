import { studyIdentity } from "./jev-study-common.mjs";
import { validateNextSkillReport } from "./jev-study-report.mjs";
import { buildCohorts } from "./jev-study-cohorts.mjs";

const { MODEL } = studyIdentity;

/** Fail closed: a matched-only pass never becomes a public two-cohort claim. */
/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Evidence containing both confirmation cohorts.
 */
export const nextSkillComparison = function nextSkillComparison(report) {
  const { studies, source, matched, hidden, development, series, parity, revision } =
    validateNextSkillReport(report);

  const cohorts = buildCohorts(studies, series);

  return {
    ...series,
    cohorts,
    model: MODEL,
    catalogRecords: matched.catalog_records,
    source: source.next_skill,
    knownInheritedLimitation:
      report.supplementary_offline_evidence?.known_inherited_limitation?.summary ?? null,
    readmePath:
      "docs/skills/jev-capability-advisor/benchmarks/README.md#next-skill-input-efficiency",
    hussiSource: `https://github.com/hussi9/skill-router/blob/${revision}/scripts/jev_choose.py`,
    confirmationExecutions: matched.completed_executions + hidden.completed_executions,
    developmentExecutions: development.completed_executions,
    completedExecutions: report.counting.completed_executions,
    parity: {
      replays: parity.replay_observations.total,
      preservedWrong: parity.replay_observations.preserved_baseline_wrong,
      preservedErrors: parity.replay_observations.preserved_baseline_errors,
    },
  };
};
