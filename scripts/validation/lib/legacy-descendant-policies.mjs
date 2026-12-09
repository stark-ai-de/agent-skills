import fs from "node:fs";
import path from "node:path";
import { compareNames, sameIdentityChain } from "./legacy-file-identity.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { toPosix } from "./legacy-paths.mjs";
import { policyPath } from "./legacy-policy-path.mjs";

const sortedNames = function sortedNames(file, relative, operation, errors) {
  try {
    return fs.readdirSync(file).toSorted(compareNames);
  } catch (error) {
    errors.push(`${relative}: unable to ${operation} forbidden evidence custody: ${error.message}`);

    return null;
  }
};

const verifyDirectory = function verifyDirectory(context, relative, before, names) {
  const { root, errors, validationRootStat } = context;

  const completed = inspectSymlinkFree(root, relative, errors, {
    label: `${relative}: forbidden evidence custody`,
    validationRootStat,
  });

  if (!completed) {
    return;
  }

  const completedNames = sortedNames(completed.file, relative, "revalidate", errors);

  if (
    completedNames &&
    (!sameIdentityChain(before.identities, completed.identities) ||
      JSON.stringify(names) !== JSON.stringify(completedNames))
  ) {
    errors.push(`${relative}: forbidden evidence custody changed during capture`);
  }
};

const walk = function walk(context, relativeDirectory, collected) {
  const { root, errors, testOnlyReadPhaseHook, validationRootStat } = context;

  const before = inspectSymlinkFree(root, relativeDirectory, errors, {
    label: `${relativeDirectory}: forbidden evidence custody`,
    validationRootStat,
  });

  if (!before?.stat.isDirectory()) {
    return;
  }

  const names = sortedNames(before.file, relativeDirectory, "enumerate", errors);

  if (!names) {
    return;
  }

  for (const name of names) {
    const relative = toPosix(path.join(relativeDirectory, name));

    const child = policyPath(root, relative, errors, {
      label: `${relative}: forbidden evidence custody entry`,
      testOnlyReadPhaseHook,
      validationRootStat,
    });

    if (!child) {
      continue;
    }

    collected.push(child);

    if (child.isDirectory) {
      walk(context, relative, collected);
    }
  }

  verifyDirectory(context, relativeDirectory, before, names);
};

export const collectForbiddenDescendantPolicies = function collectForbiddenDescendantPolicies(
  directoryPolicy,
  context,
) {
  if (!directoryPolicy?.isDirectory) {
    return [];
  }

  const collected = [];
  walk(context, directoryPolicy.relative, collected);

  return collected;
};
