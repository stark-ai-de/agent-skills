import { validateUnitMetadata } from "./legacy-reference-coverage-metadata.mjs";
import { hasExactKeys } from "../lib/legacy-lineage-values.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { inspectCoverageSource } from "./legacy-reference-coverage-source.mjs";
import { inspectCoverageTargets } from "./legacy-reference-coverage-targets.mjs";
import { expectedCommit, expectedFiles } from "./legacy-reference-trust.mjs";

const unitKeys = ["id", "source", "kind", "summary", "disposition", "rationale", "targets"];

const validateCoverageHeader = function validateCoverageHeader(coverage, context) {
  const { errors, label, sourceLockRelative } = context;

  if (!hasExactKeys(coverage, ["schema", "sourceCommit", "sourceLock", "units"])) {
    errors.push(
      `${label}: top level must contain exactly schema, sourceCommit, sourceLock, and units`,
    );
  }

  if (coverage.schema !== 1) {
    errors.push(`${label}: schema must be 1`);
  }

  if (coverage.sourceCommit !== expectedCommit) {
    errors.push(`${label}: sourceCommit must match the source lock`);
  }

  if (coverage.sourceLock !== toPosix(sourceLockRelative)) {
    errors.push(`${label}: sourceLock must point to the repo-only lock`);
  }
};

const requiresGuideExample = function requiresGuideExample(
  entry,
  sourceCodeBlocks,
  hasGuideExampleTarget,
) {
  return (
    sourceCodeBlocks > 0 && entry.disposition !== "explicitly-rejected" && !hasGuideExampleTarget
  );
};

const validateUnitTargets = function validateUnitTargets(entry, label, sourceCodeBlocks, context) {
  const { errors } = context;

  if (!Array.isArray(entry.targets) || entry.targets.length === 0) {
    errors.push(`${label}: every coverage unit requires at least one active target`);

    return;
  }

  const { hasGuideExampleTarget, hasAcceptedLongTarget } = inspectCoverageTargets(
    entry,
    label,
    context,
  );

  if (!hasAcceptedLongTarget) {
    errors.push(
      `${label}: every legacy unit requires an exact Accepted canonical Long Decision target`,
    );
  }

  if (entry.disposition === "explicitly-rejected" && !hasAcceptedLongTarget) {
    errors.push(
      `${label}: explicitly rejected content must name its governing Accepted canonical Long Decision target`,
    );
  }

  if (requiresGuideExample(entry, sourceCodeBlocks, hasGuideExampleTarget)) {
    errors.push(
      `${label}: every preserved or adapted historical code example requires a current Guide code or example target`,
    );
  }
};

const inspectCoverageUnit = function inspectCoverageUnit(entry, index, context) {
  const { errors, label, seenUnits, coverageSourceContext } = context;
  const entryLabel = `${label}:units[${index}]`;

  if (!hasExactKeys(entry, unitKeys)) {
    errors.push(`${entryLabel}: must use the exact coverage-unit schema`);

    return;
  }

  if (seenUnits.has(entry.id)) {
    errors.push(`${entryLabel}: duplicate coverage ID ${entry.id}`);
  }

  seenUnits.add(entry.id);

  const { sourceCodeBlocks, skip } = inspectCoverageSource(
    entry,
    entryLabel,
    coverageSourceContext,
  );

  if (skip) {
    return;
  }

  validateUnitMetadata(entry, entryLabel, sourceCodeBlocks, errors);
  validateUnitTargets(entry, entryLabel, sourceCodeBlocks, context);
};

const validatePartition = function validatePartition(file, facts, partition, context) {
  const { errors, label } = context;

  if (partition.nextLine !== facts.lineCount + 1) {
    errors.push(`${label}: ${file} coverage ends before locked line ${facts.lineCount}`);
  }

  for (let index = 1; index <= facts.h2Headings.length; index += 1) {
    if (!partition.coveredHeadings.has(index)) {
      errors.push(`${label}: ${file} is missing H2 section ${String(index).padStart(2, "0")}`);
    }
  }

  if (partition.codeBlocks !== facts.codeBlocks) {
    errors.push(
      `${label}: ${file} accounts for ${partition.codeBlocks} of ${facts.codeBlocks} code examples`,
    );
  }
};

const validatePartitions = function validatePartitions(context) {
  const { sourceFacts, partitions } = context;

  for (const file of expectedFiles) {
    const facts = sourceFacts.get(file);
    const partition = partitions.get(file);

    if (!facts || !partition) {
      continue;
    }

    validatePartition(file, facts, partition, context);
  }
};

export const validateReferenceCoverage = function validateReferenceCoverage(coverage, options) {
  if (!coverage) {
    return;
  }

  const label = toPosix(options.coverageRelative);
  const context = { ...options, label };
  validateCoverageHeader(coverage, context);

  if (!Array.isArray(coverage.units)) {
    options.errors.push(`${label}: units must be an array`);

    return;
  }

  const partitions = new Map(
    expectedFiles.map((file) => [
      file,
      {
        nextLine: 1,
        coveredHeadings: new Set(),
        partsByHeading: new Map(),
        codeBlocks: 0,
      },
    ]),
  );

  const coverageSourceContext = {
    errors: options.errors,
    sourceFacts: options.sourceFacts,
    partitions,
    previousFileIndex: -1,
  };

  const unitContext = { ...context, partitions, coverageSourceContext, seenUnits: new Set() };

  for (const [index, entry] of coverage.units.entries()) {
    inspectCoverageUnit(entry, index, unitContext);
  }

  validatePartitions(unitContext);
};
