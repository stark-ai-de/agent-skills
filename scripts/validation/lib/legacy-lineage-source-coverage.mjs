import { sourceUnitKey } from "./legacy-lineage-values.mjs";

export const collectSourceUnits = function collectSourceUnits(units, context) {
  const { errors, fingerprints, sourceFingerprints, sourcePath } = context;
  const occurrences = new Map();

  for (const unit of units) {
    const key = sourceUnitKey(unit.heading, unit.marker);
    occurrences.set(key, (occurrences.get(key) ?? 0) + 1);

    for (const fingerprint of sourceFingerprints(unit.marker)) {
      fingerprints.add(fingerprint);
    }
  }

  for (const unit of units) {
    const key = sourceUnitKey(unit.heading, unit.marker);
    const count = occurrences.get(key) ?? 0;

    if (count > 1) {
      errors.push(
        `${sourcePath}: duplicate material source unit ${JSON.stringify(unit.marker)} under ${JSON.stringify(unit.heading)}; found ${count} occurrences`,
      );
    }
  }

  return new Set(units.map((unit) => sourceUnitKey(unit.heading, unit.marker)));
};

const aggregateDisposition = function aggregateDisposition(outcomes) {
  if (outcomes.every((outcome) => outcome === "preserved")) {
    return "preserved";
  }

  if (outcomes.every((outcome) => outcome === "explicitly-rejected")) {
    return "explicitly-rejected";
  }

  return "adapted";
};

export const validateSourceMapping = function validateSourceMapping(entry, units, context) {
  const { errors, mappedSourceCounts, outcomes, sourcePath } = context;

  if (outcomes.length === entry.expectations.length) {
    const disposition = aggregateDisposition(outcomes);

    if (entry.disposition !== disposition) {
      errors.push(
        `${sourcePath}: case disposition must match aggregate expectation outcomes (${disposition})`,
      );
    }
  }

  for (const unit of units) {
    const key = sourceUnitKey(unit.heading, unit.marker);
    const count = mappedSourceCounts.get(key) ?? 0;

    if (count !== 1) {
      errors.push(
        `${sourcePath}: material source unit ${JSON.stringify(unit.marker)} under ${JSON.stringify(unit.heading)} is not mapped exactly once; found ${count}`,
      );
    }
  }
};

export const validateSourceCoverage = function validateSourceCoverage(
  expectedSourceMap,
  seenSourcePaths,
  errors,
) {
  for (const sourcePath of expectedSourceMap.keys()) {
    const count = seenSourcePaths.get(sourcePath) ?? 0;

    if (count === 0) {
      errors.push(`${sourcePath}: uncovered staged-deletion contract`);
    } else if (count > 1) {
      errors.push(`${sourcePath}: duplicate legacy source path; found ${count} dispositions`);
    }
  }
};
