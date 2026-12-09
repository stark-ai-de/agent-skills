import path from "node:path";

import { countAuthorizedFingerprints } from "./legacy-authorized-fingerprints.mjs";
import { sealDirectoryWitnesses } from "./legacy-directory-witnesses.mjs";
import { sha256 } from "./legacy-file-identity.mjs";
import { sealReadWitnesses } from "./legacy-file-witnesses.mjs";
import { inspectLineageCases } from "./legacy-lineage-cases.mjs";
import { allowedDispositions } from "./legacy-lineage-dispositions.mjs";
import { containsLeakSegment, leakSegments } from "./legacy-lineage-leak-segments.mjs";
import { inspectRuntimePayload } from "./legacy-lineage-runtime.mjs";
import { validateSourceCoverage } from "./legacy-lineage-source-coverage.mjs";
import {
  analyzeEvidence,
  decodedStructuredExtraCount,
  normalizeStructuredEvidencePart,
} from "./legacy-lineage-structured-evidence.mjs";
import { normalize } from "./legacy-lineage-values.mjs";
import {
  fingerprintOccurrenceCountInForms,
  visibleMarkerForms,
} from "./legacy-lineage-visible-evidence.mjs";
import { resolveInside } from "./legacy-paths.mjs";
import { sealPolicyWitnesses } from "./legacy-policy-witnesses.mjs";

const prepareAssessment = function prepareAssessment(context) {
  const runtimeRoot =
    context.runtimePolicy?.absolute ?? resolveInside(context.root, context.runtimeDirectory);

  if (!runtimeRoot) {
    context.errors.push(
      `${context.runtimeDirectory}: runtimeDirectory must be repository-relative`,
    );
  }

  return {
    baselineHashes: new Set(),
    baselineSegments: new Set(),
    dispositions: Object.fromEntries([...allowedDispositions].map((value) => [value, 0])),
    forbiddenRuntimeBasenames: new Set([path.basename(context.manifestRelative)]),
    manifestHash: sha256(context.manifestBytes),
    materialFingerprints: new Set(),
    runtimeRoot,
    seenSourcePaths: new Map(),
    targetIdentityPaths: new Map(),
    targetPolicyCache: new Map(),
    validatedRuntimeTargets: [],
  };
};

const inspectAssessmentCases = function inspectAssessmentCases(context, state) {
  const result = inspectLineageCases(context.manifest.cases, {
    ...context,
    ...state,
    leakSegments,
  });

  validateSourceCoverage(context.expectedSourceMap, state.seenSourcePaths, context.errors);

  return result;
};

const inspectAssessmentRuntime = function inspectAssessmentRuntime(context, state) {
  const authorizedFingerprintCounts = countAuthorizedFingerprints(
    state.validatedRuntimeTargets,
    context.errors,
    normalize,
  );

  return inspectRuntimePayload({
    ...context,
    ...state,
    authorizedFingerprintCounts,
    evidence: {
      analyze: analyzeEvidence,
      containsLeakSegment,
      countOccurrences: fingerprintOccurrenceCountInForms,
      decodedExtraCount: decodedStructuredExtraCount,
      normalizePart: normalizeStructuredEvidencePart,
      visibleForms: visibleMarkerForms,
    },
  });
};

const sealAssessment = function sealAssessment(context, state, runtimeLeafPolicies) {
  const {
    activePolicies,
    directoryWitnesses,
    errors,
    forbiddenPolicies,
    policyWitnessContext,
    readWitnesses,
    root,
    runtimePolicy,
    sealState,
    testOnlyReadPhaseHook,
    validationRootStat,
  } = context;

  const policies = [
    ...activePolicies,
    ...forbiddenPolicies,
    ...(runtimePolicy ? [runtimePolicy] : []),
    ...state.targetPolicyCache.values(),
    ...runtimeLeafPolicies,
  ];

  sealPolicyWitnesses(policies, policyWitnessContext);
  sealDirectoryWitnesses(root, directoryWitnesses, errors, {
    testOnlyReadPhaseHook,
    validationRootStat,
  });
  sealReadWitnesses(root, readWitnesses, errors, { testOnlyReadPhaseHook, validationRootStat });
  sealState.closed = true;
  sealDirectoryWitnesses(root, directoryWitnesses, errors, {
    testOnlyReadPhaseHook,
    validationRootStat,
    invokeHook: false,
  });
  sealPolicyWitnesses(policies, policyWitnessContext, { invokeHook: false });
};

export const assessLineageManifest = function assessLineageManifest(context) {
  const state = prepareAssessment(context);
  const { expectationCount, sourceUnitCount } = inspectAssessmentCases(context, state);
  const runtimeLeafPolicies = inspectAssessmentRuntime(context, state);
  sealAssessment(context, state, runtimeLeafPolicies);

  return {
    cases: context.manifest.cases.length,
    expectations: expectationCount,
    sourceUnits: sourceUnitCount,
    dispositions: state.dispositions,
  };
};
