import path from "node:path";

import { collectForbiddenDescendantPolicies } from "./legacy-descendant-policies.mjs";
import { policyPath } from "./legacy-policy-path.mjs";
import {
  exactSourcePolicy,
  matchesPolicyPath,
  validatePolicyWitness,
} from "./legacy-policy-witnesses.mjs";

const captureActivePolicies = function captureActivePolicies(context) {
  const { activeTargetRoots, root, errors, testOnlyReadPhaseHook, validationRootStat } = context;

  const policies = activeTargetRoots
    .map((entry) =>
      policyPath(root, entry, errors, {
        label: `${entry}: active target root`,
        testOnlyReadPhaseHook,
        validationRootStat,
      }),
    )
    .filter(Boolean);

  for (const policy of policies) {
    if (!policy.isDirectory) {
      errors.push(`${policy.relative}: active target root must be a directory`);
    }
  }

  return policies;
};

const captureForbiddenPolicies = function captureForbiddenPolicies(context) {
  const {
    root,
    errors,
    expectedSources,
    manifestRelative,
    expectedBaselineDirectory,
    forbiddenEvidenceRoots,
    testOnlyReadPhaseHook,
    validationRootStat,
    policyWitnessContext,
  } = context;

  const exactSources = expectedSources.map((entry) =>
    exactSourcePolicy(entry.path, policyWitnessContext),
  );

  const policies = [
    ...exactSources,
    policyPath(root, manifestRelative, errors, {
      label: `${manifestRelative}: forbidden lineage evidence`,
      testOnlyReadPhaseHook,
      validationRootStat,
    }),
    policyPath(root, expectedBaselineDirectory, errors, {
      label: `${expectedBaselineDirectory}: forbidden lineage baseline root`,
      testOnlyReadPhaseHook,
      validationRootStat,
    }),
    ...forbiddenEvidenceRoots.map((entry) =>
      policyPath(root, entry, errors, {
        label: `${entry}: forbidden lineage evidence root`,
        testOnlyReadPhaseHook,
        validationRootStat,
      }),
    ),
  ].filter(Boolean);

  const forbiddenRoots = [...policies];

  for (const policy of forbiddenRoots) {
    policies.push(
      ...collectForbiddenDescendantPolicies(policy, {
        root,
        errors,
        testOnlyReadPhaseHook,
        validationRootStat,
      }),
    );
  }

  return policies;
};

const captureRuntimePolicy = function captureRuntimePolicy(activePolicies, context) {
  const {
    root,
    errors,
    runtimeDirectory,
    testOnlyReadPhaseHook,
    validationRootStat,
    policyWitnessContext,
  } = context;

  const policy = policyPath(root, runtimeDirectory, errors, {
    label: `${runtimeDirectory}: runtime payload root`,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  if (policy && !policy.isDirectory) {
    errors.push(`${runtimeDirectory}: runtimeDirectory must name a directory`);
  }

  testOnlyReadPhaseHook?.({
    file: path.resolve(root),
    phase: "after-policy-capture",
    relativePath: ".",
  });
  const runtimeStable = policy ? validatePolicyWitness(policy, policyWitnessContext) : false;

  const stableActive = activePolicies.filter((item) =>
    validatePolicyWitness(item, policyWitnessContext),
  );

  if (
    policy &&
    runtimeStable &&
    !stableActive.some((item) => item.isDirectory && matchesPolicyPath(policy, item))
  ) {
    errors.push(`${runtimeDirectory}: runtimeDirectory must be inside activeTargetRoots`);
  }

  return policy;
};

export const captureLineagePolicies = function captureLineagePolicies(context) {
  const activePolicies = captureActivePolicies(context);
  const forbiddenPolicies = captureForbiddenPolicies(context);
  const runtimePolicy = captureRuntimePolicy(activePolicies, context);

  return { activePolicies, forbiddenPolicies, runtimePolicy };
};
