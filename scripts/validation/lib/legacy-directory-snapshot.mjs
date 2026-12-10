import fs from "node:fs";

import { compareNames, sameIdentityChain } from "./legacy-file-identity.mjs";
import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";

export const inspectDirectoryNames = (file) => fs.readdirSync(file).toSorted(compareNames);

export const captureDirectory = ({ root, relativePath, errors, rootStat, inspectError }, first) => {
  const inspectPath = () =>
    inspectSymlinkFree(root, relativePath, errors, { validationRootStat: rootStat });

  try {
    const initial = first ?? inspectPath();

    if (!initial) {
      return null;
    }

    const names = inspectDirectoryNames(initial.file);
    const completed = inspectPath();

    if (!completed) {
      return null;
    }

    const completedNames = inspectDirectoryNames(completed.file);
    const final = inspectPath();

    if (!final) {
      return null;
    }

    return { identities: [initial, completed, final], names: [names, completedNames], final };
  } catch (error) {
    errors.push(`${inspectError}: ${error.message}`);

    return null;
  }
};

export const matchesDirectorySnapshot = (before, names, current) =>
  current.identities.every(
    (entry) =>
      sameNode(before.stat, entry.stat) && sameIdentityChain(before.identities, entry.identities),
  ) && current.names.every((entries) => JSON.stringify(names) === JSON.stringify(entries));
