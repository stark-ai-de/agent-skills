import fs from "node:fs";
import { sameIdentityChain } from "./legacy-file-identity.mjs";
import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { toPosix } from "./legacy-paths.mjs";

const resolveRealPath = function resolveRealPath(file, errors, label) {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    errors.push(`${label}: unable to resolve real path: ${error.message}`);

    return null;
  }
};

const inspectRealPath = function inspectRealPath(real, errors, label) {
  try {
    return fs.statSync(real, { bigint: true });
  } catch (error) {
    errors.push(`${label}: unable to inspect resolved real path: ${error.message}`);

    return null;
  }
};

const matchesResolvedPath = function matchesResolvedPath(inspected, completed, realStat) {
  return (
    sameIdentityChain(inspected.identities, completed.identities) &&
    sameNode(inspected.stat, realStat)
  );
};

export const policyPath = function policyPath(
  root,
  relativePath,
  errors,
  { label, testOnlyReadPhaseHook, validationRootStat },
) {
  const inspected = inspectSymlinkFree(root, relativePath, errors, { label, validationRootStat });

  if (!inspected) {
    return null;
  }

  const hookContext = {
    file: inspected.file,
    relativePath: toPosix(inspected.normalized),
  };

  testOnlyReadPhaseHook?.({ ...hookContext, phase: "before-realpath" });
  const real = resolveRealPath(inspected.file, errors, label);

  if (real === null) {
    return null;
  }

  testOnlyReadPhaseHook?.({ ...hookContext, phase: "after-realpath" });
  const completed = inspectSymlinkFree(root, relativePath, errors, { label, validationRootStat });

  if (!completed) {
    return null;
  }

  const realStat = inspectRealPath(real, errors, label);

  if (!realStat) {
    return null;
  }

  if (!matchesResolvedPath(inspected, completed, realStat)) {
    errors.push(`${label}: path identity changed while resolving the real path`);

    return null;
  }

  return {
    absolute: inspected.file,
    dev: inspected.stat.dev,
    ino: inspected.stat.ino,
    isDirectory: inspected.stat.isDirectory(),
    isFile: inspected.stat.isFile(),
    identities: completed.identities,
    label,
    real,
    relative: toPosix(inspected.normalized),
    stat: inspected.stat,
  };
};
