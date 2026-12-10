import fs from "node:fs";
import path from "node:path";

import { isText } from "../lib/legacy-lineage-values.mjs";
import {
  componentIdentity,
  lstatSymlinkFreePath,
  sameNodeIdentity,
} from "./legacy-reference-paths.mjs";

const inspectAnchoredLeaf = function inspectAnchoredLeaf(context) {
  const { anchoredLeafName, anchoredParent, errors, rel, symlinkError } = context;

  if (
    !isText(anchoredLeafName) ||
    anchoredLeafName.length === 0 ||
    path.basename(anchoredLeafName) !== anchoredLeafName
  ) {
    errors.push(`${rel}: anchored payload leaf must be one path component`);

    return null;
  }

  let parentStat;
  let leafStat;

  try {
    parentStat = fs.statSync(".", { bigint: true });
    leafStat = fs.lstatSync(anchoredLeafName, { bigint: true });
  } catch (error) {
    errors.push(`${rel}: unable to inspect cwd-anchored payload leaf: ${error.message}`);

    return null;
  }

  if (!sameNodeIdentity(anchoredParent.stat, parentStat)) {
    errors.push(`${rel}: anchored payload parent changed before file inspection`);

    return null;
  }

  if (leafStat.isSymbolicLink()) {
    errors.push(symlinkError ?? `${rel}: every path component must be symlink-free; found ${rel}`);

    return null;
  }

  return {
    identities: [...anchoredParent.identities, componentIdentity(rel, leafStat)],
    stat: leafStat,
  };
};

export const inspectInitialRead = function inspectInitialRead(context) {
  const {
    anchoredParent,
    anchoredLeafName,
    resolvedRoot,
    resolvedFile,
    errors,
    rel,
    symlinkError,
  } = context;

  const initial = anchoredParent
    ? inspectAnchoredLeaf(context)
    : lstatSymlinkFreePath(resolvedRoot, resolvedFile, errors, { symlinkError });

  if (!initial) {
    return null;
  }

  if (!initial.stat.isFile()) {
    errors.push(`${rel}: expected a regular, non-symlink file`);

    return null;
  }

  return { initial, openPath: anchoredParent ? anchoredLeafName : resolvedFile };
};
