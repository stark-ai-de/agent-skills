import fs from "node:fs";
import path from "node:path";

const POSIX_SEPARATOR = "/";

export const toPosix = function toPosix(relativePath) {
  return relativePath.split(path.sep).join(POSIX_SEPARATOR);
};

export const fromPosix = function fromPosix(relativePath) {
  return path.join(...relativePath.split(POSIX_SEPARATOR));
};

export const lstatOrNull = function lstatOrNull(filePath) {
  try {
    return fs.lstatSync(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

export const assertInside = function assertInside(root, target) {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);
  const relative = path.relative(resolvedRoot, resolvedTarget);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`path escapes repository root: ${target}`);
  }

  let current = resolvedRoot;

  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current);

    if (!stat) {
      break;
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`path contains a symlinked component: ${target}`);
    }
  }
};

export const assertSafeNode = function assertSafeNode(filePath, relativePath) {
  const stat = fs.lstatSync(filePath);

  if (stat.isSymbolicLink()) {
    throw new Error(`symlink is not allowed in generated source: ${relativePath}`);
  }

  if (!stat.isDirectory() && !stat.isFile()) {
    throw new Error(`special file is not allowed in generated source: ${relativePath}`);
  }

  return stat;
};
