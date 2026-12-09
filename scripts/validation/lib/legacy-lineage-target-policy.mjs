import { policyPath } from "./legacy-policy-path.mjs";
import { matchesPolicyPath, validatePolicyWitness } from "./legacy-policy-witnesses.mjs";

const resolveTargetPolicy = function resolveTargetPolicy(target, context) {
  const { root, errors, targetPolicyCache, testOnlyReadPhaseHook, validationRootStat } = context;
  let policy = targetPolicyCache.get(target.path);

  if (!policy) {
    policy = policyPath(root, target.path, errors, {
      label: target.path,
      testOnlyReadPhaseHook,
      validationRootStat,
    });

    if (policy) {
      targetPolicyCache.set(target.path, policy);
    }
  }

  return policy;
};

const hasDuplicateIdentity = function hasDuplicateIdentity(target, policy, stable, context) {
  if (!stable || !policy.isFile) {
    return false;
  }

  const identityKey = `${policy.dev}:${policy.ino}`;
  const priorPath = context.targetIdentityPaths.get(identityKey);

  if (priorPath && priorPath !== target.path) {
    context.errors.push(
      `${target.path}: distinct target paths must not share the same file identity as ${priorPath}`,
    );

    return true;
  }

  if (!priorPath) {
    context.targetIdentityPaths.set(identityKey, target.path);
  }

  return false;
};

export const inspectTargetPolicy = function inspectTargetPolicy(target, context) {
  const { activePolicies, errors, forbiddenPolicies, policyWitnessContext, runtimePolicy } =
    context;

  const targetPolicy = resolveTargetPolicy(target, context);

  if (!targetPolicy) {
    return null;
  }

  const stable = validatePolicyWitness(targetPolicy, policyWitnessContext);
  const duplicateTargetIdentity = hasDuplicateIdentity(target, targetPolicy, stable, context);

  const activePoliciesAtUse = activePolicies.filter((policy) =>
    validatePolicyWitness(policy, policyWitnessContext),
  );

  const forbiddenPoliciesAtUse = forbiddenPolicies
    .filter((policy) => matchesPolicyPath(targetPolicy, policy))
    .filter((policy) => validatePolicyWitness(policy, policyWitnessContext));

  const runtimePolicyAtUse =
    runtimePolicy && validatePolicyWitness(runtimePolicy, policyWitnessContext);

  const allowedTarget =
    stable &&
    activePoliciesAtUse.some(
      (policy) => policy.isDirectory && matchesPolicyPath(targetPolicy, policy),
    );

  if (!allowedTarget) {
    errors.push(
      `${target.path}: target real path is outside the explicit activeTargetRoots allowlist`,
    );
  }

  const forbiddenTarget = forbiddenPoliciesAtUse.length > 0;

  if (forbiddenTarget) {
    errors.push(
      `${target.path}: lineage targets must not point to source, baseline, manifest, or evidence custody`,
    );
  }

  return {
    targetPolicy,
    duplicateTargetIdentity,
    allowedTarget,
    forbiddenTarget,
    runtimePolicyAtUse,
  };
};
