import { studyIdentity } from "./jev-study-common.mjs";

const { OURS, HUSSI } = studyIdentity;

/**
 * @param {number} ours - Candidate tokens.
 * @param {number} theirs - Reference tokens.
 */
const percentage = (ours, theirs) => (1 - ours / theirs) * 100;

/**
 * @param {{ spec: (typeof import("./jev-study-common.mjs").studyIdentity.SPECS)[number], study: import("./jev-next-skill-contract.d.mts").NextSkillStudy }[]} studies - Validated study cohorts.
 * @param {ReturnType<typeof import("./jev-measurement-series.mjs").measurementSeries>} series - Reviewed measurement identity.
 */
export const buildCohorts = function buildCohorts(studies, series) {
  return studies.slice(0, 2).map(({ spec, study }) => {
    const rows = [
      { id: OURS, label: "Our Jev · next skill", highlight: true },
      { id: HUSSI[0], label: "Published Hussi9 chooser" },
      { id: HUSSI[1], label: "Hussi9 + our HTTPS client", experiment: true },
    ].map((row) => {
      const skill = study.groups.skill[row.id];
      const none = study.groups.none[row.id];

      return {
        ...row,
        skillCorrect: skill.correct,
        skillObservations: skill.n,
        noneCorrect: none.correct,
        noneObservations: none.n,
        errors: study.groups.all[row.id].errors,
        medianInputTokens: skill.input_tokens_per_fully_reported_selection.median,
        totalInputTokens: skill.input_tokens_for_all_scheduled_selections,
        noneMedianInputTokens: none.input_tokens_per_fully_reported_selection.median,
        noneTotalInputTokens: none.input_tokens_for_all_scheduled_selections,
        allTotalInputTokens: study.groups.all[row.id].input_tokens_for_all_scheduled_selections,
        medianLatencyMs: skill.selection_latency_ms.median,
      };
    });

    return {
      id: spec.id,
      label:
        series.previouslyExposed && spec.id === "next-skill-hidden32"
          ? "Repeated confirmation"
          : spec.label,
      date: study.window.started_at.slice(0, 10),
      rows,
      skillObservations: spec.skill,
      noneObservations: spec.none,
      reductionVsPublished: percentage(rows[0].totalInputTokens, rows[1].totalInputTokens),
      reductionVsControl: percentage(rows[0].totalInputTokens, rows[2].totalInputTokens),
      pooledControlFaster: rows[2].medianLatencyMs < rows[0].medianLatencyMs,
    };
  });
};
