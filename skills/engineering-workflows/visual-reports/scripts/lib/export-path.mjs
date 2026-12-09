// SPDX-License-Identifier: Apache-2.0
import { lstat, mkdir, realpath } from "node:fs/promises";
import path from "node:path";

const splitOutputPath = (relativePath) => {
  if (
    Object(relativePath) === relativePath ||
    Object.getPrototypeOf(relativePath ?? false) !== String.prototype ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("Invalid bundle output path");
  }

  const parts = relativePath.split(/[\\/]/u);

  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Invalid bundle output path");
  }

  return parts;
};

const directoryInfo = async (directory, create) => {
  try {
    return await lstat(directory);
  } catch (error) {
    if (error.code !== "ENOENT" || !create) {
      throw error;
    }

    await mkdir(directory);

    return lstat(directory);
  }
};

const resolveParent = async (parent, parts, create, index = 0) => {
  if (index >= parts.length - 1) {
    return parent;
  }

  const part = parts[index];
  const next = path.join(parent, part);
  const info = await directoryInfo(next, create);

  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(`Unsafe bundle directory: ${part}`);
  }

  return resolveParent(next, parts, create, index + 1);
};

const verifyOutputFile = async (target, relativePath) => {
  try {
    const info = await lstat(target);

    if (info.isSymbolicLink() || !info.isFile()) {
      throw new Error(`Not a regular bundle output: ${relativePath}`);
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
};

/** Resolve a bundle output without traversing symlinked directories or files. */
export const resolveExportTarget = async function resolveExportTarget(
  destination,
  relativePath,
  { create = false } = {},
) {
  const parts = splitOutputPath(relativePath);
  const root = await realpath(destination);
  const parent = await resolveParent(root, parts, create);
  const target = path.join(parent, parts.at(-1));
  const relative = path.relative(root, target);

  if (!relative || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("Bundle path escapes destination");
  }

  await verifyOutputFile(target, relativePath);

  return target;
};
