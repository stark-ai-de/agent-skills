import fs from "node:fs";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import {
  componentIdentity,
  lstatSymlinkFreePath,
  sameComponentIdentity,
  sameNodeIdentity,
} from "./legacy-reference-paths.mjs";

const inspectCompletedPath = function inspectCompletedPath(context) {
  const {
    anchoredParent,
    anchoredLeafName,
    errors,
    rel,
    resolvedRoot,
    resolvedFile,
    symlinkError,
  } = context;

  if (!anchoredParent) {
    const completed = lstatSymlinkFreePath(resolvedRoot, resolvedFile, errors, { symlinkError });

    return completed ? { completed, stable: true } : null;
  }

  try {
    const parentStat = fs.statSync(".", { bigint: true });
    const leafStat = fs.lstatSync(anchoredLeafName, { bigint: true });
    const stable = sameNodeIdentity(anchoredParent.stat, parentStat);

    if (!stable) {
      errors.push(`${rel}: anchored payload parent changed while reading the opened descriptor`);
    }

    if (leafStat.isSymbolicLink()) {
      errors.push(
        symlinkError ?? `${rel}: every path component must be symlink-free; found ${rel}`,
      );

      return null;
    }

    return {
      completed: {
        identities: [...anchoredParent.identities, componentIdentity(rel, leafStat)],
        stat: leafStat,
      },
      stable,
    };
  } catch (error) {
    errors.push(`${rel}: unable to re-inspect cwd-anchored payload leaf: ${error.message}`);

    return null;
  }
};

const matchingParents = function matchingParents(initial, completed) {
  const initialParents = initial.identities.slice(0, -1);
  const completedParents = completed.identities.slice(0, -1);

  return (
    initialParents.length === completedParents.length &&
    initialParents.every((identity, index) =>
      sameComponentIdentity(identity, completedParents[index]),
    )
  );
};

const inspectLexicalPath = function inspectLexicalPath(completedStat, context) {
  const { anchoredParent, resolvedRoot, resolvedFile, errors, symlinkError, rel } = context;
  const lexical = lstatSymlinkFreePath(resolvedRoot, resolvedFile, errors, { symlinkError });

  if (!lexical) {
    return null;
  }

  let stable = true;
  const lexicalParents = lexical.identities.slice(0, -1);

  if (
    anchoredParent.identities.length !== lexicalParents.length ||
    anchoredParent.identities.some(
      (identity, index) => !sameComponentIdentity(identity, lexicalParents[index]),
    )
  ) {
    errors.push(`${rel}: parent path components changed while reading the opened descriptor`);
    stable = false;
  }

  if (!sameFileObservation(completedStat, lexical.stat)) {
    errors.push(`${rel}: file path identity changed after reading the opened descriptor`);
    stable = false;
  }

  return stable;
};

const matchingLeaf = function matchingLeaf(initial, completed, stat) {
  return (
    sameComponentIdentity(initial.identities.at(-1), completed.identities.at(-1)) &&
    sameFileObservation(stat, completed.stat)
  );
};

const matchingDescriptor = function matchingDescriptor(opened, completed, buffer) {
  return sameFileObservation(opened, completed) && BigInt(buffer.byteLength) === completed.size;
};

const inspectOptionalLexicalPath = function inspectOptionalLexicalPath(stat, context) {
  return context.anchoredParent ? inspectLexicalPath(stat, context) : true;
};

export const validateReadSnapshot = function validateReadSnapshot(
  initial,
  openedStat,
  snapshot,
  context,
) {
  const { completedStat, buffer } = snapshot;
  const { errors, rel } = context;
  let stable = true;

  if (!matchingDescriptor(openedStat, completedStat, buffer)) {
    errors.push(`${rel}: file identity changed while reading the opened descriptor`);
    stable = false;
  }

  const observed = inspectCompletedPath(context);

  if (!observed) {
    return null;
  }

  if (!observed.stable) {
    stable = false;
  }

  if (!matchingParents(initial, observed.completed)) {
    errors.push(`${rel}: parent path components changed while reading the opened descriptor`);
    stable = false;
  }

  if (!matchingLeaf(initial, observed.completed, completedStat)) {
    errors.push(`${rel}: file path identity changed after reading the opened descriptor`);
    stable = false;
  }

  if (!inspectOptionalLexicalPath(completedStat, context)) {
    stable = false;
  }

  return stable ? observed.completed : null;
};
