import { allowedDispositions } from "./legacy-lineage-dispositions.mjs";
import path from "node:path";

import { sha256 } from "./legacy-file-identity.mjs";
import { readRegularFile } from "./legacy-file-read.mjs";
import { hasExactKeys, isText, normalize } from "./legacy-lineage-values.mjs";
import { resolveInside } from "./legacy-paths.mjs";
import { policyPath } from "./legacy-policy-path.mjs";

const caseKeys = [
  "sourcePath",
  "baselinePath",
  "sourceSha256",
  "disposition",
  "reason",
  "expectations",
];

const readBaseline = function readBaseline(entry, context) {
  const {
    root,
    errors,
    forbiddenPolicies,
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  } = context;

  const policy = policyPath(root, entry.baselinePath, errors, {
    label: `${entry.baselinePath}: forbidden locked baseline file`,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  if (policy) {
    forbiddenPolicies.push(policy);
  }

  return readRegularFile(root, entry.baselinePath, errors, {
    purpose: "locked legacy baseline",
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  });
};

const recordBaselineEvidence = function recordBaselineEvidence(bytes, hash, context) {
  if (!hash) {
    return;
  }

  context.baselineHashes.add(hash);

  for (const segment of context.leakSegments(bytes)) {
    context.baselineSegments.add(segment);
  }
};

const validateBaselineHash = function validateBaselineHash(entry, bytes, context) {
  const { errors, expectedSourceMap } = context;
  const actualSourceHash = bytes ? sha256(bytes) : null;
  const trustedSourceHash = expectedSourceMap.get(entry.sourcePath);

  if (!/^[0-9a-f]{64}$/u.test(entry.sourceSha256 ?? "")) {
    errors.push(`${entry.sourcePath}: sourceSha256 must be a lowercase SHA-256`);
  }

  if (trustedSourceHash && entry.sourceSha256 !== trustedSourceHash) {
    errors.push(
      `${entry.sourcePath}: source sha256 does not match the independent HEAD trust anchor`,
    );
  }

  if (actualSourceHash && entry.sourceSha256 !== actualSourceHash) {
    errors.push(`${entry.baselinePath}: baseline bytes do not match sourceSha256`);
  }

  recordBaselineEvidence(bytes, actualSourceHash, context);
};

const validateDisposition = function validateDisposition(entry, context) {
  const { dispositions, errors } = context;
  const { sourcePath } = entry;

  if (allowedDispositions.has(entry.disposition)) {
    dispositions[entry.disposition] += 1;
  } else {
    errors.push(`${sourcePath}: disposition must be preserved, adapted, or explicitly-rejected`);
  }

  if (!isText(entry.reason) || normalize(entry.reason).length < 20) {
    errors.push(`${sourcePath}: reason must be a non-empty reviewed explanation`);
  }

  if (
    entry.disposition === "explicitly-rejected" &&
    !/\breject(?:ed)?\b/iu.test(entry.reason ?? "")
  ) {
    errors.push(`${sourcePath}: explicitly-rejected reason must say reject or rejected`);
  }
};

const trackSource = function trackSource(entry, context) {
  const {
    errors,
    expectedBaselineDirectory,
    expectedSourceMap,
    forbiddenRuntimeBasenames,
    seenSourcePaths,
  } = context;

  const { sourcePath } = entry;
  seenSourcePaths.set(sourcePath, (seenSourcePaths.get(sourcePath) ?? 0) + 1);

  if (!expectedSourceMap.has(sourcePath)) {
    errors.push(`${sourcePath}: source is outside the exact staged-deletion contract`);
  }

  const expectedBaselinePath = `${expectedBaselineDirectory}/${path.posix.basename(sourcePath)}`;
  forbiddenRuntimeBasenames.add(path.posix.basename(expectedBaselinePath));

  if (entry.baselinePath !== expectedBaselinePath) {
    errors.push(`${sourcePath}: baselinePath must be ${expectedBaselinePath}`);
  }
};

export const inspectLineageCase = function inspectLineageCase(entry, label, context) {
  const { errors, root } = context;

  if (!hasExactKeys(entry, caseKeys)) {
    errors.push(`${label}: must use the exact legacy-case lineage case schema`);

    return null;
  }

  if (!isText(entry.sourcePath) || !resolveInside(root, entry.sourcePath)) {
    errors.push(`${label}: sourcePath must be repository-relative`);

    return null;
  }

  trackSource(entry, context);
  const baselineBytes = readBaseline(entry, context);
  validateBaselineHash(entry, baselineBytes, context);
  validateDisposition(entry, context);

  if (!Array.isArray(entry.expectations) || entry.expectations.length === 0) {
    errors.push(`${entry.sourcePath}: expectations must map every material legacy unit`);

    return null;
  }

  return { sourcePath: entry.sourcePath, baselineBytes };
};
