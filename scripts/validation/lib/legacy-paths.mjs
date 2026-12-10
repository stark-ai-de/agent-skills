import path from "node:path";

const isPathString = (value) => Object(value) !== value && String(value) === value;

export const toPosix = (value) => value.split(path.sep).join("/");

export const normalizedRelativePath = (relativePath) => {
  if (
    !isPathString(relativePath) ||
    relativePath.length === 0 ||
    path.isAbsolute(relativePath) ||
    relativePath.includes("\0")
  ) {
    return null;
  }

  const normalized = path.normalize(relativePath);

  if (normalized === "." || normalized === ".." || normalized.startsWith(`..${path.sep}`)) {
    return null;
  }

  return normalized;
};

export const canonicalNormalizedRelativePath = (relativePath) => {
  if (
    !isPathString(relativePath) ||
    relativePath.includes("\\") ||
    path.posix.isAbsolute(relativePath) ||
    path.posix.normalize(relativePath) !== relativePath
  ) {
    return null;
  }

  return normalizedRelativePath(relativePath);
};

export const resolveInside = (root, relativePath) => {
  const normalized = normalizedRelativePath(relativePath);

  if (!normalized) {
    return null;
  }

  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, normalized);

  return resolved.startsWith(`${resolvedRoot}${path.sep}`) ? resolved : null;
};
