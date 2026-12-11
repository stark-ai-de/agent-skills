import fs from "node:fs";
import path from "node:path";

import { compareNames, sameIdentityChain } from "./legacy-file-identity.mjs";
import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { resolveInside, toPosix } from "./legacy-paths.mjs";
import { policyPath } from "./legacy-policy-path.mjs";

const isSameOrInside = function isSameOrInside(candidate, parent) {
  return candidate === parent || candidate.startsWith(`${parent}${path.sep}`);
};

const matchesPolicyCapture = function matchesPolicyCapture(policy, observation) {
  const { current, completed, real, realStat } = observation;

  return (
    completed &&
    sameIdentityChain(policy.identities, current.identities) &&
    sameIdentityChain(policy.identities, completed.identities) &&
    sameNode(policy.stat, current.stat) &&
    sameNode(policy.stat, completed.stat) &&
    sameNode(policy.stat, realStat) &&
    real === policy.real
  );
};

const defaultPolicyCheck = { invokeHook: true, phase: "before-policy-use" };

export const validatePolicyWitness = function validatePolicyWitness(
  policy,
  { root, errors, testOnlyReadPhaseHook, validationRootStat },
  options = defaultPolicyCheck,
) {
  const { invokeHook, phase } = options;

  if (!policy.identities) {
    return true;
  }

  if (invokeHook) {
    testOnlyReadPhaseHook?.({
      file: policy.absolute,
      phase,
      relativePath: policy.relative,
    });
  }

  const current = inspectSymlinkFree(root, policy.relative, errors, {
    label: policy.label,
    validationRootStat,
  });

  if (!current) {
    return false;
  }

  let real;
  let realStat;

  try {
    real = fs.realpathSync.native(current.file);
    realStat = fs.statSync(real, { bigint: true });
  } catch (error) {
    errors.push(`${policy.label}: unable to reseal policy path: ${error.message}`);

    return false;
  }

  const completed = inspectSymlinkFree(root, policy.relative, errors, {
    label: policy.label,
    validationRootStat,
  });

  if (!matchesPolicyCapture(policy, { current, completed, real, realStat })) {
    errors.push(`${policy.label}: policy path identity changed after capture`);

    return false;
  }

  return true;
};

export const sealPolicyWitnesses = function sealPolicyWitnesses(
  policies,
  context,
  { invokeHook = true } = {},
) {
  const ordered = [...new Set(policies)].toSorted((left, right) =>
    compareNames(left.relative, right.relative),
  );

  for (const [passIndex, pass] of [ordered, ordered.toReversed()].entries()) {
    for (const policy of pass) {
      validatePolicyWitness(policy, context, {
        invokeHook: invokeHook && passIndex === 0,
        phase: "before-policy-final-seal",
      });
    }
  }
};

const sameFilePolicy = function sameFilePolicy(target, policy) {
  return target.isFile && policy.isFile && target.dev === policy.dev && target.ino === policy.ino;
};

export const matchesPolicyPath = function matchesPolicyPath(target, policy) {
  if (sameFilePolicy(target, policy)) {
    return true;
  }

  if (policy.isDirectory) {
    return (
      isSameOrInside(target.absolute, policy.absolute) ||
      (policy.real && isSameOrInside(target.real, policy.real))
    );
  }

  return target.absolute === policy.absolute || (policy.real && target.real === policy.real);
};

const exactLexicalPolicy = function exactLexicalPolicy(root, relativePath) {
  const absolute = resolveInside(root, relativePath);

  return absolute
    ? {
        absolute,
        dev: null,
        ino: null,
        isDirectory: false,
        isFile: true,
        real: null,
        relative: toPosix(path.normalize(relativePath)),
      }
    : null;
};

export const exactSourcePolicy = function exactSourcePolicy(
  relativePath,
  { root, errors, testOnlyReadPhaseHook, validationRootStat },
) {
  const absolute = resolveInside(root, relativePath);

  if (!absolute) {
    return null;
  }

  try {
    fs.lstatSync(absolute, { bigint: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      return exactLexicalPolicy(root, relativePath);
    }

    errors.push(`${relativePath}: unable to inspect forbidden legacy source: ${error.message}`);

    return null;
  }

  errors.push(`${relativePath}: staged-deletion source must remain absent`);

  return policyPath(root, relativePath, errors, {
    label: `${relativePath}: forbidden legacy source`,
    testOnlyReadPhaseHook,
    validationRootStat,
  });
};
