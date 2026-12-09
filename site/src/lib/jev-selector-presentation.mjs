const speedLabelFor = ({ included, factor, errors }) => {
  if (!included) {
    return errors ? "Incomplete selection" : "Details only";
  }

  if (factor === null) {
    return "Native baseline";
  }

  if (factor > 1) {
    return "Faster skill selection";
  }

  return factor < 1 ? "Native selects faster" : "Same median selection speed";
};

const exclusionFor = (included, { errors, n }) => {
  if (included) {
    return null;
  }

  return errors
    ? `Incomplete selection in ${errors} of ${n} observations. The original candidate-pool limit prevents a complete timing comparison.`
    : "Retained in the details under this comparison's scope.";
};

const timingAnnouncement = (medianSeconds, factor, exclusionReason) => {
  if (exclusionReason !== null) {
    return exclusionReason;
  }

  const speed =
    factor === null ? "Native baseline" : `${factor.toFixed(2)} times the Native selection speed`;

  return `${medianSeconds.toFixed(2)} seconds median. ${speed}`;
};

const verifyAuditedFactor = (factors, arm, factor, assertReport) => {
  if (factors && factor !== null) {
    assertReport(Math.abs(factors[arm] - factor) < 1e-10, "independent factor mismatch");
  }
};

const buildRow = (definition, { grouped, chartArms, factors, assertReport }) => {
  const { skill, none, all } = grouped[definition.arm];
  const included = chartArms.includes(definition.arm);

  const factor =
    !included || definition.arm === "native"
      ? null
      : grouped.native.skill.medianMs / skill.medianMs;

  verifyAuditedFactor(factors, definition.arm, factor, assertReport);

  const id = { jev: "jev_session", hussi: "hussi_original" }[definition.arm] ?? definition.arm;
  const speedLabel = speedLabelFor({ included, factor, errors: all.errors });
  const exclusionReason = exclusionFor(included, all);
  const medianSeconds = included ? skill.medianMs / 1000 : null;
  const p95Seconds = included ? skill.p95Ms / 1000 : null;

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
    announcement: `${definition.label}: ${timingAnnouncement(medianSeconds, factor, exclusionReason)}. ${skill.correct} of ${skill.n} correct accepted choices; ${skill.abstentions} abstentions. Product features: ${definition.features.map((f) => `${f.label}: ${f.value}`).join("; ")}.`,
  };
};

export const presentSelectorRows = (selectors, context) =>
  selectors.map((definition) => buildRow(definition, context));
