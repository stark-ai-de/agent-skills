/**
 * @param {import("./jev-selector-schema.mjs").Task} row - Sanitized task definition.
 */
const hasValidCaseLabels = (row) =>
  Array.isArray(row.allowed_ids) &&
  Array.isArray(row.forbidden_ids) &&
  (row.category === "none" ? row.allowed_ids.length === 0 : row.allowed_ids.length > 0);

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Schema validated comparison report.
 * @param {Pick<import("./jev-selector-contract.d.mts").SelectorChecks, "assertReport" | "digest">} checks - Evidence validation predicates.
 */
export const validateSelectorCases = (report, checks) => {
  const { digest } = checks;

  /** @type {("catalog_sha256" | "tasks_sha256" | "freeze_sha256" | "raw_manifest_sha256" | "audit_sha256")[]} */
  const provenanceKeys = [
    "catalog_sha256",
    "tasks_sha256",
    "freeze_sha256",
    "raw_manifest_sha256",
    "audit_sha256",
  ];

  for (const key of provenanceKeys) {
    checks.assertReport(digest(report.provenance?.[key]), `missing ${key}`);
  }

  checks.assertReport(
    Array.isArray(report.cases) &&
      report.cases.length === 32 &&
      new Set(report.cases.map((row) => row.id)).size === 32,
    "case identities",
  );
  checks.assertReport(
    report.cases.filter((row) => row.category === "skill").length === 24 &&
      report.cases.filter((row) => row.category === "none").length === 8,
    "case categories",
  );
  const cases = new Map(report.cases.map((row) => [row.id, row]));

  for (const row of report.cases) {
    checks.assertReport(hasValidCaseLabels(row), "case labels");
  }

  return cases;
};

/**
 * @param {import("./jev-selector-schema.mjs").Selector} row - Selector definition.
 * @param {string[] | undefined} featureLabels - Common feature ordering.
 * @param {Pick<import("./jev-selector-contract.d.mts").SelectorChecks, "assertReport" | "isText">} checks - Evidence validation predicates.
 */
const validateSelectorFeatures = (row, featureLabels, checks) => {
  const { isText } = checks;

  checks.assertReport(
    isText(row.label) && row.label.length > 0 && isText(row.info),
    "selector labels",
  );
  checks.assertReport(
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
  checks.assertReport(
    row.features.every((feature, index) => feature.label === featureLabels?.[index]),
    "feature order mismatch",
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").Selector} row - Selector definition.
 * @param {Pick<import("./jev-selector-contract.d.mts").SelectorChecks, "assertReport" | "isText">} checks - Evidence validation predicates.
 */
const validateSelectorSource = (row, checks) => {
  const { isText } = checks;

  if (row.arm === "native") {
    checks.assertReport(row.requested_model === "gpt-6-luna", "Native source model");
  } else {
    checks.assertReport(
      /^[a-f0-9]{40}$/u.test(row.revision ?? "") &&
        (row.sourceUrl ?? "").startsWith("https://github.com/") &&
        isText(row.requested_model) &&
        row.requested_model.startsWith("jev"),
      "selector source/model",
    );
  }

  checks.assertReport(
    row.resolved_model === null || isText(row.resolved_model),
    "unknown model must be explicit",
  );
};

/**
 * @param {import("./jev-selector-schema.mjs").SelectorReport} report - Schema validated comparison report.
 * @param {Pick<import("./jev-selector-contract.d.mts").SelectorChecks, "assertReport" | "isText"> & { selectorArms: string[] }} checks - Evidence validation predicates and allowed selectors.
 */
export const validateSelectorDefinitions = (report, checks) => {
  const { isText, selectorArms } = checks;

  checks.assertReport(
    Array.isArray(report.selectors) &&
      report.selectors.length === 7 &&
      new Set(report.selectors.map((row) => row.arm)).size === 7 &&
      report.selectors.every((row) => selectorArms.includes(row.arm)),
    "selector identities",
  );

  const featureLabels = report.selectors[0]?.features?.map((feature) => feature.label);

  for (const row of report.selectors) {
    validateSelectorFeatures(row, featureLabels, { assertReport: checks.assertReport, isText });
    validateSelectorSource(row, { assertReport: checks.assertReport, isText });
  }
};
