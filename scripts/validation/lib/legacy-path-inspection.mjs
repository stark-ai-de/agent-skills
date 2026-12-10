import fs from "node:fs";
import path from "node:path";

import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { normalizedRelativePath, toPosix } from "./legacy-paths.mjs";

const inspectRoot = (resolvedRoot, errors, label, validationRootStat) => {
  let stat;

  try {
    stat = fs.lstatSync(resolvedRoot, { bigint: true });
  } catch (error) {
    errors.push(`${label}: unable to inspect repository root: ${error.message}`);

    return null;
  }

  if (validationRootStat && !sameNode(validationRootStat, stat)) {
    errors.push(`${label}: validation root identity changed after capture`);

    return null;
  }

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    errors.push(`${label}: repository root must be a symlink-free directory`);

    return null;
  }

  return stat;
};

const inspectComponent = (file, errors, { display, isParent, label }) => {
  let stat;

  try {
    stat = fs.lstatSync(file, { bigint: true });
  } catch (error) {
    errors.push(
      error?.code === "ENOENT"
        ? `${label}: missing required file`
        : `${label}: unable to inspect path component ${display}: ${error.message}`,
    );

    return null;
  }

  if (stat.isSymbolicLink()) {
    errors.push(`${label}: path components must be symlink-free; found ${display}`);

    return null;
  }

  if (isParent && !stat.isDirectory()) {
    errors.push(`${label}: expected path component ${display} to be a directory`);

    return null;
  }

  return stat;
};

export const inspectSymlinkFree = (
  root,
  relativePath,
  errors,
  { label = relativePath, validationRootStat } = {},
) => {
  const normalized = normalizedRelativePath(relativePath);
  const resolvedRoot = path.resolve(root);

  if (!normalized) {
    errors.push(`${label || "<missing>"}: expected a repository-relative path`);

    return null;
  }

  const rootStat = inspectRoot(resolvedRoot, errors, label, validationRootStat);

  if (!rootStat) {
    return null;
  }

  const identities = [{ display: ".", stat: rootStat }];
  let file = resolvedRoot;

  const components = normalized.split(path.sep);

  for (const [index, component] of components.entries()) {
    file = path.join(file, component);

    const display = toPosix(path.relative(resolvedRoot, file));

    const stat = inspectComponent(file, errors, {
      display,
      isParent: index < components.length - 1,
      label,
    });

    if (!stat) {
      return null;
    }

    identities.push({ display, stat });
  }

  return { file, identities, normalized, stat: identities.at(-1).stat };
};
