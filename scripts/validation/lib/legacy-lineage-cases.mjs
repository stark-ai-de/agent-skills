import { inspectLineageCase } from "./legacy-lineage-case.mjs";
import { validateExpectation } from "./legacy-lineage-expectation.mjs";
import { collectSourceUnits, validateSourceMapping } from "./legacy-lineage-source-coverage.mjs";
import { inspectLineageTargets } from "./legacy-lineage-targets.mjs";
import { materialUnits } from "./legacy-markdown-headings.mjs";

const inspectExpectations = function inspectExpectations(entry, units, sourcePath, context) {
  const { errors, materialFingerprints, sourceFingerprints } = context;

  const allowedSourceUnits = collectSourceUnits(units, {
    errors,
    fingerprints: materialFingerprints,
    sourceFingerprints,
    sourcePath,
  });

  const mappedSourceCounts = new Map();
  const expectationOutcomes = [];
  let count = 0;

  for (const [index, expectation] of entry.expectations.entries()) {
    count += 1;
    const label = `${sourcePath}: expectations[${index}]`;

    if (
      !validateExpectation(expectation, label, {
        allowedSourceUnits,
        caseDisposition: entry.disposition,
        errors,
        expectationOutcomes,
        mappedSourceCounts,
      })
    ) {
      continue;
    }

    inspectLineageTargets(expectation, label, context);
  }

  validateSourceMapping(entry, units, {
    errors,
    mappedSourceCounts,
    outcomes: expectationOutcomes,
    sourcePath,
  });

  return count;
};

const inspectCase = function inspectCase(entry, index, context) {
  const { manifestRelative, decodeUtf8, errors } = context;
  const label = `${manifestRelative}: cases[${index}]`;
  const inspected = inspectLineageCase(entry, label, context);

  if (!inspected) {
    return { expectations: 0, sourceUnits: 0 };
  }

  const { sourcePath, baselineBytes } = inspected;

  const baselineText = baselineBytes
    ? (decodeUtf8(baselineBytes, `${entry.baselinePath}: locked legacy baseline`, errors) ?? "")
    : "";

  const units = materialUnits(sourcePath, baselineText, errors);
  const expectations = inspectExpectations(entry, units, sourcePath, context);

  return { expectations, sourceUnits: units.length };
};

export const inspectLineageCases = function inspectLineageCases(cases, context) {
  let expectationCount = 0;
  let sourceUnitCount = 0;

  for (const [index, entry] of cases.entries()) {
    const result = inspectCase(entry, index, context);
    expectationCount += result.expectations;
    sourceUnitCount += result.sourceUnits;
  }

  return { expectationCount, sourceUnitCount };
};
