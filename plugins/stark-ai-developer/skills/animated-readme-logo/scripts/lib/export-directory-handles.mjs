import { constants, lstatSync, realpathSync } from "node:fs";
import nodePath from "node:path";
import { ExportError, fail } from "./export-errors.mjs";
import { isWithin } from "./export-paths.mjs";

export const nativeDirectoryChainSnapshot = function nativeDirectoryChainSnapshot(directory) {
  const absolute = nodePath.resolve(directory);
  const { root } = nodePath.parse(absolute);
  const suffix = nodePath.relative(root, absolute);
  const paths = [root];
  let current = root;

  for (const component of suffix.split(nodePath.sep).filter(Boolean)) {
    current = nodePath.join(current, component);
    paths.push(current);
  }

  return paths.map((path) => {
    const stats = lstatSync(path);

    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      throw new Error("transactional directory chains must not contain symlinks");
    }

    return { path, dev: stats.dev, ino: stats.ino };
  });
};

const directoryChanged = function directoryChanged(before, after) {
  return (
    before.dev !== after.dev ||
    before.ino !== after.ino ||
    after.isSymbolicLink() ||
    !after.isDirectory()
  );
};

export const outputDirectoryIdentity = function outputDirectoryIdentity(root, directory, label) {
  let before;
  let canonical;
  let after;

  try {
    before = lstatSync(directory);

    if (before.isSymbolicLink()) {
      fail("ROOT_ESCAPE", `${label} parent component must not be a symlink`, "io");
    }

    if (!before.isDirectory()) {
      fail("INVALID_OUTPUT", `${label} parent components must be real directories`, "io");
    }

    canonical = realpathSync(directory);
    after = lstatSync(directory);
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }

    fail("INVALID_OUTPUT", `${label} parent component could not be inspected`, "io");
  }

  if (directoryChanged(before, after)) {
    fail("INVALID_OUTPUT", `${label} parent component changed during inspection`, "io");
  }

  if (!isWithin(root, canonical)) {
    fail("ROOT_ESCAPE", `${label} parent escaped the declared repository root`, "io");
  }

  return { path: directory, canonical, dev: after.dev, ino: after.ino };
};

export const descriptorDirectoryRoot = function descriptorDirectoryRoot() {
  if (process.platform === "linux") {
    return "/proc/self/fd";
  }

  return process.platform === "win32" ? null : "/dev/fd";
};

export const directoryOpenFlags = function directoryOpenFlags() {
  return (
    constants.O_RDONLY +
    (constants.O_DIRECTORY ?? 0) +
    (process.platform === "win32" ? 0 : (constants.O_NOFOLLOW ?? 0))
  );
};

export const descriptorPath = function descriptorPath(descriptor) {
  const root = descriptorDirectoryRoot();

  return root ? `${root}/${descriptor}` : null;
};
