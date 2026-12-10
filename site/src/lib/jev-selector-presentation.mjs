/**
 * @param {{included: boolean, factor: number | null, errors: number}} context - Timing qualification and observed errors.
 */
const speedLabelFor = ({ included, factor, errors }) => {
  if (!included) {
    return errors > 0 ? "Incomplete selection" : "Details only";
  }

  if (factor === null) {
    return "Native baseline";
  }

  if (factor > 1) {
    return "Faster skill selection";
  }

  return factor < 1 ? "Native selects faster" : "Same median selection speed";
};

/**
 * @param {boolean} included - Whether timing is qualified.
 * @param {{errors: number, n: number}} group - Observed group accounting.
 */
const exclusionFor = (included, { errors, n }) => {
  if (included) {
    return null;
  }

  return errors > 0
    ? `Incomplete selection in ${errors} of ${n} observations. The original candidate-pool limit prevents a complete timing comparison.`
    : "Retained in the details under this comparison's scope.";
};

/**
 * @param {number | null} medianSeconds - Measured median.
 * @param {number | null} factor - Qualified selection speed ratio.
 * @param {string | null} exclusionReason - Reason for withholding timing.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
const timingAnnouncement = (medianSeconds, factor, exclusionReason, assertReport) => {
  if (exclusionReason !== null) {
    return exclusionReason;
  }

  assertReport(medianSeconds !== null, "missing qualified timing");

  const speed =
    factor === null ? "Native baseline" : `${factor.toFixed(2)} times the Native selection speed`;

  return `${medianSeconds.toFixed(2)} seconds median. ${speed}`;
};

/**
 * @param {Record<string, number> | undefined} factors - Independently audited speed ratios.
 * @param {string} arm - Selector identity.
 * @param {number | null} factor - Recomputed speed ratio.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
const verifyAuditedFactor = (factors, arm, factor, assertReport) => {
  if (factors !== undefined && factor !== null) {
    assertReport(Math.abs(factors[arm] - factor) < 1e-10, "independent factor mismatch");
  }
};

/**
 * @param {number | null} value - Recorded timing metric.
 * @param {import("./jev-selector-contract.d.mts").AssertReport} assertReport - Evidence assertion.
 */
const qualifiedTiming = (value, assertReport) => {
  assertReport(value !== null, "missing qualified timing");

  return value;
};

/**
 * @param {import("./jev-selector-schema.mjs").Selector} definition - Selector definition.
 * @param {import("./jev-selector-contract.d.mts").SelectorPresentationContext} context - Validated presentation context.
 */
const buildRow = (definition, { grouped, chartArms, factors, assertReport }) => {
  const { skill, none, all } = grouped[definition.arm];
  const included = chartArms.includes(definition.arm);

  const factor =
    !included || definition.arm === "native"
      ? null
      : qualifiedTiming(grouped.native.skill.medianMs, assertReport) /
        qualifiedTiming(skill.medianMs, assertReport);

  verifyAuditedFactor(factors, definition.arm, factor, assertReport);

  const id = { jev: "jev_session", hussi: "hussi_original" }[definition.arm] ?? definition.arm;
  const speedLabel = speedLabelFor({ included, factor, errors: all.errors });
  const exclusionReason = exclusionFor(included, all);
  const medianSeconds = included ? qualifiedTiming(skill.medianMs, assertReport) / 1000 : null;
  const p95Seconds = included ? qualifiedTiming(skill.p95Ms, assertReport) / 1000 : null;

  return {
    ...definition,
    id,
    factor,
    speedLabel,
    speedQualified: included,
    errorLabel: null,
    exclusionReason,
    medianSeconds,
    p95Seconds,
    correct: skill.correct,
    observations: skill.n,
    abstentions: skill.abstentions,
    noneCorrect: none.correct,
    noneObservations: none.n,
    errors: all.errors,
    groups: { skill, none, all },
    githubAriaLabel: `Open ${definition.label} source on GitHub (new tab)`,
    announcement: `${definition.label}: ${timingAnnouncement(medianSeconds, factor, exclusionReason, assertReport)}. ${skill.correct} of ${skill.n} correct accepted choices; ${skill.abstentions} abstentions. Product features: ${definition.features.map((f) => `${f.label}: ${f.value}`).join("; ")}.`,
  };
};

/**
 * @param {import("./jev-selector-schema.mjs").Selector[]} selectors - Recorded selector definitions.
 * @param {import("./jev-selector-contract.d.mts").SelectorPresentationContext} context - Validated presentation context.
 */
export const presentSelectorRows = (selectors, context) =>
  selectors.map((definition) => buildRow(definition, context));
