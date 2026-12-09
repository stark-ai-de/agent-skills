import fs from "node:fs";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import {
  componentIdentity,
  lstatSymlinkFreePath,
  sameComponentIdentity,
  sameNodeIdentity,
} from "./legacy-reference-paths.mjs";

const inspectAnchoredDirectory = function inspectAnchoredDirectory(context) {
  const { anchoredEntryName, anchoredParent, errors, rel } = context;
  let parentStat;
  let leafStat;

  try {
    parentStat = fs.statSync(".", { bigint: true });
    leafStat = fs.lstatSync(anchoredEntryName, { bigint: true });
  } catch (error) {
    errors.push(`${rel}: unable to inspect cwd-anchored payload directory: ${error.message}`);

    return null;
  }

  if (!sameNodeIdentity(anchoredParent.stat, parentStat)) {
    errors.push(`${rel}: payload parent changed before child traversal`);

    return null;
  }

  if (leafStat.isSymbolicLink()) {
    errors.push(`${rel}: every path component must be symlink-free; found ${rel}`);

    return null;
  }

  return {
    identities: [...anchoredParent.identities, componentIdentity(rel, leafStat)],
    stat: leafStat,
  };
};

export const inspectInitialDirectory = function inspectInitialDirectory(context) {
  const { anchoredParent, resolvedRoot, resolvedDirectory, errors, rel } = context;

  const initial = anchoredParent
    ? inspectAnchoredDirectory(context)
    : lstatSymlinkFreePath(resolvedRoot, resolvedDirectory, errors);

  if (!initial) {
    return null;
  }

  if (!initial.stat.isDirectory()) {
    errors.push(`${rel}: expected a regular, non-symlink directory`);

    return null;
  }

  return initial;
};

export const verifyFinalDirectory = function verifyFinalDirectory(initial, completedStat, context) {
  const { resolvedRoot, resolvedDirectory, errors, rel } = context;
  const completed = lstatSymlinkFreePath(resolvedRoot, resolvedDirectory, errors);

  if (!completed) {
    return false;
  }

  if (
    initial.identities.length !== completed.identities.length ||
    initial.identities.some(
      (identity, index) => !sameComponentIdentity(identity, completed.identities[index]),
    ) ||
    (completedStat && !sameFileObservation(completedStat, completed.stat))
  ) {
    errors.push(`${rel}: directory path identity changed after cwd-anchored traversal`);

    return false;
  }

  return true;
};

export const restoreTraversalParent = function restoreTraversalParent(context) {
  const { entered, anchoredParent, previousDirectory, previousDirectoryStat, errors, rel } =
    context;

  let stable = true;

  try {
    if (entered && anchoredParent) {
      process.chdir("..");
    } else {
      process.chdir(previousDirectory);
    }

    const returnedStat = fs.statSync(".", { bigint: true });

    if (!sameNodeIdentity(previousDirectoryStat, returnedStat)) {
      errors.push(`${rel}: traversal returned through a different parent directory`);
      stable = false;
      process.chdir(previousDirectory);
    }
  } catch (error) {
    errors.push(`${rel}: unable to restore traversal parent directory: ${error.message}`);
    stable = false;

    try {
      process.chdir(previousDirectory);
    } catch {
      // The validation already fails closed; retain the original restoration error.
    }
  }

  return stable;
};

export const captureTraversalReturn = function captureTraversalReturn(rel, errors) {
  const directory = process.cwd();

  try {
    return { directory, stat: fs.statSync(".", { bigint: true }) };
  } catch (error) {
    errors.push(`${rel}: unable to inspect traversal return directory: ${error.message}`);

    return null;
  }
};

export const openTraversalAnchor = function openTraversalAnchor(context, state) {
  const { anchoredEntryName, resolvedDirectory, errors, rel, initial } = context;

  try {
    process.chdir(anchoredEntryName ?? resolvedDirectory);
    state.entered = true;
    state.anchoredStat = fs.statSync(".", { bigint: true });
  } catch (error) {
    errors.push(`${rel}: unable to establish cwd-anchored directory traversal: ${error.message}`);
    state.stable = false;
  }

  if (state.entered && !state.anchoredStat.isDirectory()) {
    errors.push(`${rel}: cwd traversal anchor is not a directory`);
    state.stable = false;
  }

  if (state.entered && !sameFileObservation(initial.stat, state.anchoredStat)) {
    errors.push(`${rel}: directory identity changed while establishing the cwd anchor`);
    state.stable = false;
  }
};
