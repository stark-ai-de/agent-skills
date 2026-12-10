import path from "node:path";

import { sha256 } from "../lib/legacy-file-identity.mjs";
import { isText } from "../lib/legacy-lineage-values.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { sealPayloadRecord } from "./legacy-reference-record-seal.mjs";
import { expectedCommit, expectedFiles } from "./legacy-reference-trust.mjs";

const forbiddenEvidenceNames = new Set([
  "legacy-reference-source-lock.json",
  "legacy-reference-coverage.json",
]);

const baselinePaths = function baselinePaths(sourceLock, { root, resolveInside }) {
  if (
    !sourceLock ||
    sourceLock.baselineDirectory !==
      `skill-evals/architecture-compass/reference-baseline/${expectedCommit}` ||
    !Array.isArray(sourceLock.files)
  ) {
    return [];
  }

  return sourceLock.files
    .filter((entry) => isText(entry?.name))
    .map((entry) => resolveInside(root, path.join(sourceLock.baselineDirectory, entry.name)))
    .filter(Boolean);
};

export const collectForbiddenEvidence = function collectForbiddenEvidence(sourceLock, context) {
  const { root, sourceLockRelative, coverageRelative, errors, readOptions, readRegularFile } =
    context;

  const files = [
    ...baselinePaths(sourceLock, context),
    path.join(root, sourceLockRelative),
    path.join(root, coverageRelative),
  ];

  const hashes = new Set();
  const bytes = [];

  for (const file of files) {
    const buffer = readRegularFile(root, file, errors, readOptions);

    if (buffer) {
      hashes.add(sha256(buffer));
      bytes.push(buffer);
    }
  }

  return { hashes, bytes };
};

const containsForbiddenEvidence = function containsForbiddenEvidence(file, buffer, root, evidence) {
  const rel = toPosix(path.relative(root, file));
  const name = path.basename(file);

  return (
    forbiddenEvidenceNames.has(name) ||
    rel.split("/").includes("reference-baseline") ||
    expectedFiles.includes(name) ||
    evidence.hashes.has(sha256(buffer)) ||
    evidence.bytes.some((forbidden) => forbidden.length > 0 && buffer.includes(forbidden))
  );
};

export const inspectPayloadEvidence = function inspectPayloadEvidence(
  traversal,
  evidence,
  context,
) {
  const { root, errors } = context;
  const snapshots = new Map();
  const sealedRecords = [];

  if (!traversal.stable) {
    return snapshots;
  }

  let stable = true;

  for (const record of traversal.records) {
    const sealed = sealPayloadRecord(root, record, errors);

    if (sealed) {
      sealedRecords.push(sealed);
      snapshots.set(record, sealed.buffer);
    } else {
      stable = false;
    }
  }

  for (const { buffer, file } of stable ? sealedRecords : []) {
    if (containsForbiddenEvidence(file, buffer, root, evidence)) {
      const rel = toPosix(path.relative(root, file));

      errors.push(
        `${rel}: repo-only legacy-reference evidence bytes must not enter the skill payload`,
      );
    }
  }

  return snapshots;
};
