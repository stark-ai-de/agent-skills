import { walkFiles } from "./legacy-reference-walk.mjs";
import { readJson, readRegularFile, resolveInside } from "./legacy-reference-input.mjs";
import { validateReferenceCoverage } from "./legacy-reference-coverage.mjs";
import { validateSourceLock } from "./legacy-reference-source-lock.mjs";
import {
  collectForbiddenEvidence,
  inspectPayloadEvidence,
} from "./legacy-reference-payload-evidence.mjs";
import { verifyFinalSnapshots } from "./legacy-reference-final-snapshots.mjs";
import fs from "node:fs";
import path from "node:path";

import { toPosix } from "../lib/legacy-paths.mjs";

const sourceLockRelative = path.join(
  "scripts",
  "validation",
  "architecture-compass",
  "legacy-reference-source-lock.json",
);

const coverageRelative = path.join(
  "scripts",
  "validation",
  "architecture-compass",
  "legacy-reference-coverage.json",
);

const skillRelative = path.join("skills", "engineering-workflows", "architecture-compass");

const relative = function relative(root, value) {
  return toPosix(path.relative(root, value));
};

const validateEvidenceDocuments = function validateEvidenceDocuments(
  sourceLock,
  coverage,
  context,
) {
  const { root, errors, readOptions } = context;

  const sourceFacts = validateSourceLock(sourceLock, {
    root,
    sourceLockRelative,
    errors,
    readOptions,
    readRegularFile,
    resolveInside,
  });

  validateReferenceCoverage(coverage, {
    coverageRelative,
    errors,
    readOptions,
    readRegularFile,
    resolveInside,
    root,
    sourceFacts,
    sourceLockRelative,
    targetFacts: new Map(),
  });

  return sourceFacts;
};

const summarizeDispositions = function summarizeDispositions(coverage) {
  const counts = { preserved: 0, adapted: 0, "explicitly-rejected": 0 };

  if (Array.isArray(coverage?.units)) {
    for (const unit of coverage.units) {
      if (Object.hasOwn(counts, unit?.disposition)) {
        counts[unit.disposition] += 1;
      }
    }
  }

  return counts;
};

const closeRetainedRecords = function closeRetainedRecords(root, kind, records, errors) {
  for (const record of records) {
    try {
      fs.closeSync(record.descriptor);
    } catch (error) {
      errors.push(
        `${relative(root ?? process.cwd(), record.file)}: unable to close retained ${kind} descriptor: ${error.message}`,
      );
    }
  }
};

const readLegacyEvidence = (root, errors, readOptions) => {
  const sourceLock = readJson(root, sourceLockRelative, errors, readOptions);
  const coverage = readJson(root, coverageRelative, errors, readOptions);

  const sourceFacts = validateEvidenceDocuments(sourceLock, coverage, {
    root,
    errors,
    readOptions,
  });

  const forbiddenEvidence = collectForbiddenEvidence(sourceLock, {
    root,
    sourceLockRelative,
    coverageRelative,
    errors,
    readOptions,
    readRegularFile,
    resolveInside,
  });

  return { coverage, sourceFacts, forbiddenEvidence };
};

const validateLegacyReferenceEvidenceInner = function validateLegacyReferenceEvidenceInner({
  root = process.cwd(),
  testOnlyReadPhaseHook = null,
  retainedPayloadRecords,
  retainedRecords,
} = {}) {
  const errors = [];

  const readOptions = {
    readPhaseHook: testOnlyReadPhaseHook,
    retainedPayloadRecords,
    retainedRecords,
  };

  const { coverage, sourceFacts, forbiddenEvidence } = readLegacyEvidence(
    root,
    errors,
    readOptions,
  );

  const skillDir = path.join(root, skillRelative);
  const payloadTraversal = walkFiles(root, skillDir, errors, { readOptions });

  const payloadSnapshotBuffers = inspectPayloadEvidence(payloadTraversal, forbiddenEvidence, {
    root,
    errors,
  });

  const dispositionCounts = summarizeDispositions(coverage);

  verifyFinalSnapshots({
    root,
    skillDir,
    payloadTraversal,
    retainedRecords,
    payloadSnapshotBuffers,
    errors,
    testOnlyReadPhaseHook,
  });

  return {
    errors: [...new Set(errors)].toSorted(),
    summary: {
      files: sourceFacts.size,
      units: Array.isArray(coverage?.units) ? coverage.units.length : 0,
      codeBlocks: [...sourceFacts.values()].reduce((sum, facts) => sum + facts.codeBlocks, 0),
      dispositions: dispositionCounts,
    },
  };
};

export const validateLegacyReferenceEvidence = function validateLegacyReferenceEvidence(
  options = {},
) {
  const retainedRecords = [];
  const retainedPayloadRecords = [];
  let result = null;

  try {
    result = validateLegacyReferenceEvidenceInner({
      ...options,
      retainedPayloadRecords,
      retainedRecords,
    });

    return result;
  } finally {
    const closeErrors = [];

    closeRetainedRecords(options.root, "payload", retainedPayloadRecords, closeErrors);
    closeRetainedRecords(options.root, "semantic", retainedRecords, closeErrors);

    if (result && closeErrors.length > 0) {
      result.errors = [...new Set([...result.errors, ...closeErrors])].toSorted();
    }
  }
};

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMain) {
  const result = validateLegacyReferenceEvidence();

  if (result.errors.length > 0) {
    console.error("Legacy Architecture Compass reference evidence validation failed:");

    for (const error of result.errors) {
      console.error(`- ${error}`);
    }

    process.exit(1);
  }

  const { files, units, codeBlocks, dispositions } = result.summary;
  console.log(
    `Legacy Architecture Compass reference evidence validated: ${files} files, ${units} sections, ${codeBlocks} code examples; ${dispositions.preserved} preserved, ${dispositions.adapted} adapted, ${dispositions["explicitly-rejected"]} explicitly rejected.`,
  );
}
