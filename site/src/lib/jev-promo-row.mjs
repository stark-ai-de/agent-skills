import { productFeatures } from "./jev-promo-variants.mjs";

/**
 * @param {ReturnType<typeof import("./jev-native-next-skill.mjs").joinNativeNextSkill>} audited - Validated Native comparison.
 */
export const summarizeNative = function summarizeNative(audited) {
  return {
    model: audited.model.requested,
    reasoning: audited.model.reasoning,
    window: {
      started_at: audited.measurement.started_at,
      summary_written_at: audited.measurement.completed_at,
    },
    groups: Object.fromEntries(
      Object.entries(audited.nativeGroups).map(([category, group]) => [
        category,
        {
          ...group,
          selection_latency_ms: { median: group.median_ms, p95: group.p95_ms },
        },
      ]),
    ),
  };
};

/**
 * @param {(typeof import("./jev-promo-variants.mjs").definitions)[number]} definition - Display variant.
 * @param {ReturnType<typeof summarizeNative>} native - Summarized Native evidence.
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Qualified confirmation cohort.
 * @param {"all" | "skill" | "none"} category - Observation category.
 */
const selectGroup = function selectGroup(definition, native, study, category) {
  return definition.id === "native"
    ? native.groups[category]
    : study.groups[category][definition.arm];
};

/**
 * @param {(typeof import("./jev-promo-variants.mjs").definitions)[number]} definition - Display variant.
 * @param {{ native: ReturnType<typeof summarizeNative>, study: import("./jev-next-skill-contract.d.mts").NextSkillStudy }} context - Validated reference and candidate evidence.
 */
const measureVariant = function measureVariant(definition, { native, study }) {
  const skill = selectGroup(definition, native, study, "skill");
  const none = selectGroup(definition, native, study, "none");
  const all = selectGroup(definition, native, study, "all");
  const medianSeconds = skill.selection_latency_ms.median / 1000;

  const skillRows = study.observations.filter(
    (row) => row.arm === definition.arm && row.category === "skill",
  );

  const timeouts =
    definition.id === "native"
      ? native.groups.skill.timeouts
      : skillRows.filter((row) => row.error?.includes("timeout") === true).length;

  const abstentions = skillRows.filter(
    (row) => row.status === "abstained" && row.error === null,
  ).length;

  const speedQualified = skill.errors === 0 && native.groups.skill.errors === 0;

  const factor =
    definition.id === "native" || !speedQualified
      ? null
      : native.groups.skill.selection_latency_ms.median / skill.selection_latency_ms.median;

  const features = productFeatures[definition.id] ?? [];

  return {
    skill,
    none,
    all,
    medianSeconds,
    timeouts,
    abstentions,
    speedQualified,
    factor,
    features,
  };
};

/**
 * @param {(typeof import("./jev-promo-variants.mjs").definitions)[number]} definition - Display variant.
 * @param {ReturnType<typeof measureVariant>} measured - Measured variant outcomes.
 */
const variantInfo = function variantInfo(
  definition,
  { skill, abstentions, timeouts, speedQualified },
) {
  if (
    definition.info === undefined ||
    definition.info.length === 0 ||
    definition.id !== "hussi_original"
  ) {
    return definition.info;
  }

  const failureNote = speedQualified
    ? ""
    : " The median includes failure returns; no selection-speed factor is claimed.";

  return `${definition.info} This run: ${skill.correct}/${skill.n} accepted correct choices; ${abstentions} abstentions and ${timeouts} timeout${timeouts === 1 ? "" : "s"}. Abstention is not necessarily a wrong guess.${failureNote}`;
};

/**
 * @param {string} id - Comparison row ID.
 * @param {boolean} speedQualified - Whether the factor is qualified.
 * @param {number | null} factor - Qualified selection speed ratio.
 */
const selectionSpeedLabel = function selectionSpeedLabel(id, speedQualified, factor) {
  if (id === "native") {
    return "Native baseline";
  }

  if (!speedQualified) {
    return "Speed factor withheld";
  }

  if (factor !== null && factor > 1) {
    return "Faster skill selection";
  }

  if (factor !== null && factor < 1) {
    return "Native selects faster";
  }

  return "Same median selection speed";
};

/**
 * @param {string} id - Comparison row ID.
 * @param {number | null} factor - Qualified selection speed ratio.
 */
const speedAnnouncement = function speedAnnouncement(id, factor) {
  if (id === "native") {
    return "Native baseline";
  }

  if (factor === null) {
    return "Speed factor withheld because the comparison includes an error";
  }

  return `${factor.toFixed(2)} times the native selection speed`;
};

/**
 * @param {(typeof import("./jev-promo-variants.mjs").definitions)[number]} definition - Display variant.
 * @param {ReturnType<typeof measureVariant>} measured - Measured variant outcomes.
 */
const variantAnnouncement = function variantAnnouncement(
  definition,
  { medianSeconds, factor, skill, features },
) {
  return `${definition.label}${definition.experimental === true ? " (internal, unpublished experiment)" : ""}: ${medianSeconds.toFixed(2)} seconds median. ${speedAnnouncement(definition.id, factor)}. ${skill.correct} of ${skill.n} correct accepted choices; ${skill.errors} error${skill.errors === 1 ? "" : "s"}. Product features: ${features.map((item) => `${item.label}: ${item.value}`).join("; ")}.`;
};

/**
 * @param {(typeof import("./jev-promo-variants.mjs").definitions)[number]} definition - Display variant.
 * @param {{ native: ReturnType<typeof summarizeNative>, study: import("./jev-next-skill-contract.d.mts").NextSkillStudy, evidence: ReturnType<typeof import("./jev-next-skill-benchmarks.mjs").nextSkillComparison> }} context - Validated reference and candidate evidence.
 */
export const makePromoRow = function makePromoRow(definition, { native, study, evidence }) {
  const measured = measureVariant(definition, { native, study });
  const { skill, none, all, medianSeconds, timeouts, speedQualified, factor, features } = measured;

  return {
    ...definition,
    info: variantInfo(definition, measured),
    features,
    sourceUrl: definition.id === "hussi_original" ? evidence.hussiSource : undefined,
    githubAriaLabel: `Open ${definition.id === "jev_session" ? "Jev Capability Advisor" : "Hussi9 skill-router"} on GitHub (new tab)`,
    factor,
    speedQualified,
    errorLabel:
      skill.errors > 0
        ? `${skill.errors} ${timeouts === skill.errors ? "timeout" : "error"}${skill.errors === 1 ? "" : "s"}`
        : null,
    speedLabel: selectionSpeedLabel(definition.id, speedQualified, factor),
    medianSeconds,
    p95Seconds: skill.selection_latency_ms.p95 / 1000,
    correct: skill.correct,
    observations: skill.n,
    noneCorrect: none.correct,
    noneObservations: none.n,
    errors: all.errors,
    announcement: variantAnnouncement(definition, measured),
  };
};
