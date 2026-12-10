import fs from "node:fs";
import path from "node:path";

import { toPosix } from "../lib/legacy-paths.mjs";

export const componentIdentity = (display, { dev, ino, mode }) => ({ display, dev, ino, mode });

export const sameNodeIdentity = (left, right) =>
  left.dev === right.dev && left.ino === right.ino && left.mode === right.mode;

export const sameComponentIdentity = (left, right) =>
  left.display === right.display && sameNodeIdentity(left, right);

const inspectComponent = (current, rel, display, errors) => {
  try {
    return fs.lstatSync(current, { bigint: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      errors.push(`${rel}: missing required file`);
    } else {
      errors.push(`${rel}: unable to inspect path component ${display}: ${error.message}`);
    }

    return null;
  }
};

const validComponent = (stat, { directory, rel, display, symlinkError }, errors) => {
  if (stat.isSymbolicLink()) {
    errors.push(
      symlinkError ?? `${rel}: every path component must be symlink-free; found ${display}`,
    );

    return false;
  }

  if (directory && !stat.isDirectory()) {
    errors.push(`${rel}: expected path component ${display} to be a directory`);

    return false;
  }

  return true;
};

const inspectComponents = (resolvedRoot, resolvedFile, errors, symlinkError) => {
  const relativePath = path.relative(resolvedRoot, resolvedFile);
  const rel = toPosix(relativePath);
  const components = relativePath.split(path.sep);
  const identities = [];
  let current = resolvedRoot;
  let stat;

  for (const [index, component] of ["", ...components].entries()) {
    current = component ? path.join(current, component) : current;

    const display = component ? toPosix(path.relative(resolvedRoot, current)) : ".";

    stat = inspectComponent(current, rel, display, errors);

    const options = { rel, display, symlinkError, directory: index < components.length };

    if (!stat || !validComponent(stat, options, errors)) {
      return null;
    }

    identities.push(componentIdentity(display, stat));
  }

  return { identities, stat };
};

export const lstatSymlinkFreePath = (root, file, errors, { symlinkError = null } = {}) => {
  const resolvedRoot = path.resolve(root);
  const resolvedFile = path.resolve(file);

  if (resolvedFile === resolvedRoot || !resolvedFile.startsWith(`${resolvedRoot}${path.sep}`)) {
    const rel = toPosix(path.relative(resolvedRoot, resolvedFile));

    errors.push(`${rel || "."}: required path must stay inside the repository`);

    return null;
  }

  return inspectComponents(resolvedRoot, resolvedFile, errors, symlinkError);
};
