import { requireEvidence } from "./jev-study-common.mjs";
import { joinNativeNextSkill } from "./jev-native-next-skill.mjs";
import { nextSkillComparison } from "./jev-next-skill-benchmarks.mjs";
import { definitions } from "./jev-promo-variants.mjs";
import { makePromoRow, summarizeNative } from "./jev-promo-row.mjs";

// Eligible public variants. Failed timing series and the unpublished control
// remain in the evidence table, outside the timing chart.
export const visibleVariantIds = ["jev_session", "hussi_original", "native"];

// Recovered discovery candidates, not measured benchmark arms. Keep them free
// of numerical defaults: missing evidence is neither zero latency nor a factor.
export const unmeasuredSelectorCandidates = [
  { label: "skill-picker", sourceUrl: "https://github.com/MuskanPaliwal/skill-picker" },
  { label: "jev-skill-suggester", sourceUrl: "https://github.com/win4r/jev-skill-suggester" },
  { label: "SkillRanker", sourceUrl: "https://github.com/Dicklesworthstone/skillranker" },
  { label: "skill-router (Lomesh)", sourceUrl: "https://github.com/lomeshdutta/skill-router" },
];

/** Every public comparison requires the source-bound Native observation audit. */
/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillReport} report - Recorded Jev studies.
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeNextSkillReport} nativeEvidence - Recorded Native study.
 */
export const promoComparison = function promoComparison(report, nativeEvidence) {
  const evidence = nextSkillComparison(report);
  const confirmation = evidence.cohorts.find((cohort) => cohort.id === "next-skill-hidden32");
  requireEvidence(confirmation !== undefined, "missing confirmation cohort");

  const study = report.studies.find((entry) => entry.study_id === confirmation.id);

  requireEvidence(study !== undefined, "missing confirmation study");
  const audited = joinNativeNextSkill(nativeEvidence, study);

  const native = summarizeNative(audited);

  const allRows = definitions
    .map((definition) => makePromoRow(definition, { native, study, evidence }))
    .toSorted((left, right) => left.medianSeconds - right.medianSeconds);

  const ours = allRows.find((row) => row.id === "jev_session");
  const hussi = allRows.find((row) => row.id === "hussi_original");
  requireEvidence(ours !== undefined && hussi !== undefined, "missing comparison variants");

  const publicRows = allRows.filter((row) => visibleVariantIds.includes(row.id));
  const rows = publicRows.filter((row) => row.speedQualified);

  return {
    defaultId: "jev_session",
    baselineId: "native",
    allRows,
    rows,
    excludedRows: publicRows.filter((row) => !row.speedQualified),
    hussiFactor:
      hussi.speedQualified && ours.speedQualified ? hussi.medianSeconds / ours.medianSeconds : null,
    inputSaving: Math.min(confirmation.reductionVsPublished, confirmation.reductionVsControl),
    skillObservations: confirmation.skillObservations,
    noneObservations: confirmation.noneObservations,
    catalogRecords: evidence.catalogRecords,
    nativeModel: native.model,
    nativeReasoning: native.reasoning,
    nativeCachedTurns: nativeEvidence.provider_prefix_cache_observations,
    jevModel: evidence.model,
    jevWindow: study.window,
    nativeWindow: native.window,
    dateLabel: [...new Set([confirmation.date, native.window.started_at.slice(0, 10)])].join(" / "),
    hussiSource: evidence.hussiSource,
    evidencePath: evidence.evidencePath,
    nativeEvidencePath: evidence.nativeEvidencePath,
    measuredRevision: evidence.measuredRevision,
    previouslyExposed: evidence.previouslyExposed,
    displayedObservations: rows.reduce(
      (total, row) => total + row.observations + row.noneObservations,
      0,
    ),
    completedNativeExecutions: native.groups.all.n,
  };
};
