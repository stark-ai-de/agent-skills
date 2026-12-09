import fs from "node:fs";
import path from "node:path";

const captureRoot = function captureRoot(root, errors) {
  try {
    const stat = fs.lstatSync(path.resolve(root), { bigint: true });

    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      errors.push("<root>: validation root must be a symlink-free directory");

      return null;
    }

    return stat;
  } catch (error) {
    errors.push(`<root>: unable to capture validation root identity: ${error.message}`);

    return null;
  }
};

export const prepareLineageContext = function prepareLineageContext(options, errors) {
  const {
    root,
    testOnlyReadPhaseHook,
    activeTargetRoots,
    forbiddenEvidenceRoots,
    expectedSources,
  } = options;

  const validationRootStat = captureRoot(root, errors);
  const policyWitnessContext = { root, errors, testOnlyReadPhaseHook, validationRootStat };

  if (!Array.isArray(activeTargetRoots) || activeTargetRoots.length === 0) {
    throw new Error("activeTargetRoots must be a non-empty explicit allowlist");
  }

  if (!Array.isArray(forbiddenEvidenceRoots)) {
    throw new TypeError("forbiddenEvidenceRoots must be an explicit array");
  }

  const expectedSourceMap = new Map(expectedSources.map((entry) => [entry.path, entry.sha256]));

  if (expectedSourceMap.size !== expectedSources.length) {
    throw new Error("expectedSources contains duplicate paths");
  }

  return { validationRootStat, policyWitnessContext, expectedSourceMap };
};
