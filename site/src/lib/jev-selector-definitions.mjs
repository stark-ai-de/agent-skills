const hasValidCaseLabels = (row) =>
  Array.isArray(row.allowed_ids) &&
  Array.isArray(row.forbidden_ids) &&
  (row.category === "none" ? row.allowed_ids.length === 0 : row.allowed_ids.length > 0);

export const validateSelectorCases = (report, { assertReport, digest }) => {
  for (const key of [
    "catalog_sha256",
    "tasks_sha256",
    "freeze_sha256",
    "raw_manifest_sha256",
    "audit_sha256",
  ]) {
    assertReport(digest(report.provenance?.[key]), `missing ${key}`);
  }

  assertReport(
    Array.isArray(report.cases) &&
      report.cases.length === 32 &&
      new Set(report.cases.map((row) => row.id)).size === 32,
    "case identities",
  );
  assertReport(
    report.cases.filter((row) => row.category === "skill").length === 24 &&
      report.cases.filter((row) => row.category === "none").length === 8,
    "case categories",
  );
  const cases = new Map(report.cases.map((row) => [row.id, row]));

  for (const row of report.cases) {
    assertReport(hasValidCaseLabels(row), "case labels");
  }

  return cases;
};

const validateSelectorFeatures = (row, featureLabels, { assertReport, isText }) => {
  assertReport(isText(row.label) && row.label.length > 0 && isText(row.info), "selector labels");
  assertReport(
    Array.isArray(row.features) &&
      row.features.length === 5 &&
      row.features.every(
        (f) =>
          ["supported", "unsupported", "neutral"].includes(f.status) &&
          isText(f.label) &&
          isText(f.value) &&
          (f.status === "neutral" || String(f.evidence_url).startsWith("https://")),
      ),
    "feature evidence",
  );
  assertReport(
    row.features.every((feature, index) => feature.label === featureLabels[index]),
    "feature order mismatch",
  );
};

const validateSelectorSource = (row, { assertReport, isText }) => {
  if (row.arm === "native") {
    assertReport(row.requested_model === "gpt-6-luna", "Native source model");
  } else {
    assertReport(
      /^[a-f0-9]{40}$/u.test(row.revision ?? "") &&
        String(row.sourceUrl ?? "").startsWith("https://github.com/") &&
        isText(row.requested_model) &&
        row.requested_model.startsWith("jev"),
      "selector source/model",
    );
  }

  assertReport(
    row.resolved_model === null || isText(row.resolved_model),
    "unknown model must be explicit",
  );
};

export const validateSelectorDefinitions = (report, { assertReport, isText, selectorArms }) => {
  assertReport(
    Array.isArray(report.selectors) &&
      report.selectors.length === 7 &&
      new Set(report.selectors.map((row) => row.arm)).size === 7 &&
      report.selectors.every((row) => selectorArms.includes(row.arm)),
    "selector identities",
  );

  const featureLabels = report.selectors[0]?.features?.map((feature) => feature.label);

  for (const row of report.selectors) {
    validateSelectorFeatures(row, featureLabels, { assertReport, isText });
    validateSelectorSource(row, { assertReport, isText });
  }
};
