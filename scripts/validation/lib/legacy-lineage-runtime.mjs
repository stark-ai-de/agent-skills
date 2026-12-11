import path from "node:path";

import { walkRuntimeFiles } from "./legacy-directory-witnesses.mjs";
import { structuredBoundaryOccurrenceCount } from "./legacy-evidence-boundaries.mjs";
import { sha256 } from "./legacy-file-identity.mjs";
import { policyPath } from "./legacy-policy-path.mjs";

const checkRuntimeWitness = function checkRuntimeWitness(relative, context) {
  const witness = context.readWitnesses.get(relative);

  if (!witness) {
    context.errors.push(`${relative}: runtime payload read witness is missing`);
  } else if (context.forbiddenIdentities.has(`${witness.stat.dev}:${witness.stat.ino}`)) {
    context.errors.push(
      `${relative}: runtime payload entry must not share an inode with forbidden evidence custody`,
    );
  }
};

const checkRawEvidence = function checkRawEvidence(bytes, relative, context) {
  const hash = sha256(bytes);

  if (context.forbiddenRuntimeBasenames.has(path.basename(relative))) {
    context.errors.push(
      `${relative}: legacy-case evidence filename must not leak into the installed runtime payload`,
    );
  }

  if (hash === context.manifestHash) {
    context.errors.push(
      `${relative}: legacy-case lineage manifest content must not leak into the installed runtime payload`,
    );
  }

  if (context.baselineHashes.has(hash)) {
    context.errors.push(
      `${relative}: legacy case source bytes must not leak into the installed runtime payload`,
    );
  }

  if (context.evidence.containsLeakSegment(bytes, context.baselineSegments)) {
    context.errors.push(
      `${relative}: legacy-case source segment must not leak into the installed runtime payload`,
    );
  }
};

const checkMaterialFingerprints = function checkMaterialFingerprints(bytes, relative, context) {
  const { evidence, errors, materialFingerprints } = context;
  const authorized = context.authorizedFingerprintCounts.get(relative) ?? new Map();
  const runtimeEvidence = evidence.analyze(bytes);

  if (runtimeEvidence.unrecognizedNamedReferences.length > 0) {
    errors.push(
      `${relative}: unrecognized CommonMark named character reference prevents complete legacy leak validation`,
    );
  }

  const visibleForms = evidence.visibleForms(bytes);

  for (const fingerprint of materialFingerprints) {
    const observed =
      evidence.countOccurrences(visibleForms, fingerprint) +
      evidence.decodedExtraCount(runtimeEvidence.stringTokens, fingerprint) +
      structuredBoundaryOccurrenceCount(
        runtimeEvidence.streams,
        fingerprint,
        evidence.normalizePart,
      );

    const allowed = authorized.get(fingerprint) ?? 0;

    if (observed > allowed) {
      errors.push(
        `${relative}: legacy-case material-unit fingerprint must not leak into the installed runtime payload`,
      );
    }
  }
};

const inspectRuntimeFile = function inspectRuntimeFile(file, context) {
  const { root, errors, runtimeLeafPolicies, testOnlyReadPhaseHook, validationRootStat } = context;
  const { buffer, relative } = file;

  const policy = policyPath(root, relative, errors, {
    label: `${relative}: runtime payload entry`,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  if (policy) {
    runtimeLeafPolicies.push(policy);
  }

  checkRuntimeWitness(relative, context);
  checkRawEvidence(buffer, relative, context);
  checkMaterialFingerprints(buffer, relative, context);
};

export const inspectRuntimePayload = function inspectRuntimePayload(context) {
  const {
    root,
    runtimeRoot,
    runtimeDirectory,
    errors,
    forbiddenPolicies,
    directoryWitnesses,
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  } = context;

  const forbiddenIdentities = new Set(
    forbiddenPolicies
      .values()
      .filter((policy) => policy.isFile && policy.dev !== null && policy.ino !== null)
      .map((policy) => `${policy.dev}:${policy.ino}`),
  );

  const runtimeLeafPolicies = [];

  if (!runtimeRoot) {
    return runtimeLeafPolicies;
  }

  const files = walkRuntimeFiles(root, runtimeDirectory, errors, {
    directoryWitnesses,
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  const fileContext = { ...context, forbiddenIdentities, runtimeLeafPolicies };

  for (const file of files) {
    inspectRuntimeFile(file, fileContext);
  }

  return runtimeLeafPolicies;
};
