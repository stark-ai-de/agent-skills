import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";

const inspectPath = function inspectPath(value, label, { allowMissing = false } = {}) {
  const resolved = path.resolve(value);
  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  let current = filesystemRoot;
  let stat = fs.lstatSync(filesystemRoot);

  for (const component of components) {
    current = path.join(current, component);

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (allowMissing && error.code === "ENOENT") {
        return null;
      }

      throw new Error(`${label} is not accessible: ${current}: ${error.message}`, { cause: error });
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`${label} found symlink component: ${current}`);
    }
  }

  return stat;
};

const requireReadableDirectory = function requireReadableDirectory(
  value,
  label,
  checkDirectoryAccess,
) {
  try {
    const stat = inspectPath(value, label);

    if (!stat.isDirectory()) {
      throw new Error(`${label} must be an existing directory: ${value}`);
    }

    checkDirectoryAccess(value);

    return stat;
  } catch (error) {
    fail(error.message, 1);
  }
};

const requireReadableRegularFile = function requireReadableRegularFile(
  value,
  label,
  openStableRegularFile,
) {
  try {
    const opened = openStableRegularFile(value, label);
    fs.closeSync(opened.descriptor);

    return opened.descriptorStat;
  } catch (error) {
    try {
      const stat = inspectPath(value, label);

      if (!stat.isFile()) {
        throw new Error(`${label} must name an existing regular, non-symlink file: ${value}`, {
          cause: error,
        });
      }
    } catch (typeError) {
      fail(typeError.message, 1);
    }

    fail(error.message, 1);
  }
};

const requireReadableFileOrDirectory = function requireReadableFileOrDirectory(
  value,
  label,
  { openStableRegularFile, checkDirectoryAccess },
) {
  try {
    const stat = inspectPath(value, label);

    if (!stat.isFile() && !stat.isDirectory()) {
      throw new Error(`${label} must name an existing regular file or directory: ${value}`);
    }

    if (stat.isDirectory()) {
      checkDirectoryAccess(value);
    } else {
      fs.accessSync(value, fs.constants.R_OK);

      const opened = openStableRegularFile(value, label);

      fs.closeSync(opened.descriptor);
    }

    return stat;
  } catch (error) {
    fail(error.message, 1);
  }
};

const isLegacyRegularFile = function isLegacyRegularFile(value, openStableRegularFile) {
  try {
    const stat = inspectPath(value, "legacy discovery", { allowMissing: true });

    if (!stat?.isFile()) {
      return false;
    }

    const opened = openStableRegularFile(value, "legacy discovery");
    fs.closeSync(opened.descriptor);

    return true;
  } catch (error) {
    fail(error.message, 1);
  }
};

export const createPathChecks = function createPathChecks({
  openStableRegularFile,
  checkDirectoryAccess,
}) {
  return {
    inspectPath,
    requireReadableDirectory: (value, label) =>
      requireReadableDirectory(value, label, checkDirectoryAccess),
    requireReadableFileOrDirectory: (value, label) =>
      requireReadableFileOrDirectory(value, label, { openStableRegularFile, checkDirectoryAccess }),
    requireReadableRegularFile: (value, label) =>
      requireReadableRegularFile(value, label, openStableRegularFile),
    isLegacyRegularFile: (value) => isLegacyRegularFile(value, openStableRegularFile),
  };
};
