import { lstatSync, realpathSync, statSync } from "node:fs";
import nodePath from "node:path";
import { fail } from "./export-errors.mjs";
import { isWithin, lexicalPath, safeRelativePath } from "./export-paths.mjs";

const nearestExistingAncestor = function nearestExistingAncestor(candidate, label) {
  let current = candidate;

  while (true) {
    try {
      lstatSync(current);

      return current;
    } catch (error) {
      if (error?.code !== "ENOENT" && error?.code !== "ENOTDIR") {
        fail("INVALID_OUTPUT", `${label} parent could not be inspected`, "io");
      }
    }

    const parent = nodePath.dirname(current);

    if (parent === current) {
      return current;
    }

    current = parent;
  }
};

const validateAncestor = function validateAncestor(root, candidate, label) {
  const ancestor = nearestExistingAncestor(nodePath.dirname(candidate), label);
  let canonicalAncestor;
  let ancestorStats;

  try {
    canonicalAncestor = realpathSync(ancestor);
    ancestorStats = statSync(canonicalAncestor);
  } catch {
    fail("INVALID_OUTPUT", `${label} has no resolvable parent directory`, "io");
  }

  if (!isWithin(root, canonicalAncestor)) {
    fail("ROOT_ESCAPE", `${label} escapes the declared repository root through a symlink`);
  }

  if (!ancestorStats.isDirectory()) {
    fail("INVALID_OUTPUT", `${label} parent must resolve through directories`, "io");
  }
};

const validateExistingOutput = function validateExistingOutput(root, candidate, label) {
  let candidateStats;

  try {
    candidateStats = lstatSync(candidate);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      fail("INVALID_OUTPUT", `${label} could not be inspected`, "io");
    }
  }

  if (!candidateStats) {
    return;
  }

  if (candidateStats.isSymbolicLink() || !candidateStats.isFile()) {
    fail("INVALID_OUTPUT", `${label} must be absent or an existing regular file`, "io");
  }

  if (!isWithin(root, realpathSync(candidate))) {
    fail("ROOT_ESCAPE", `${label} escapes the declared repository root through a symlink`);
  }
};

export const safeOutputPath = function safeOutputPath(root, value, label, expectedExtension) {
  safeRelativePath(value, label, expectedExtension);
  const candidate = lexicalPath(root, value, label);
  validateAncestor(root, candidate, label);
  validateExistingOutput(root, candidate, label);

  return candidate;
};
