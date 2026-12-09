import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";
import { openStableRegularFile } from "./backup-path-security.mjs";

export const inspectPath = function inspectPath(value, label, { allowMissing = false } = {}) {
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
      throw new Error(`${label} contains symlink component: ${current}`);
    }
  }

  return stat;
};

export const requireReadableDirectory = function requireReadableDirectory(value, label) {
  try {
    const stat = inspectPath(value, label);

    if (!stat.isDirectory()) {
      throw new Error(`${label} must be an existing directory: ${value}`);
    }

    fs.accessSync(value, fs.constants.R_OK + fs.constants.X_OK);

    return stat;
  } catch (error) {
    fail(error.message, 1);
  }
};

export const requireReadableRegularFile = function requireReadableRegularFile(value, label) {
  try {
    const opened = openStableRegularFile(value, label);
    fs.closeSync(opened.descriptor);

    return opened.descriptorStat;
  } catch (error) {
    if (error.message.includes("regular")) {
      fail(error.message, 1);
    }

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

export const walkRegularFiles = function walkRegularFiles(directory) {
  const files = [];

  const visit = function visit(current) {
    requireReadableDirectory(current, "legacy discovery directory");
    let entries;

    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      fail(`legacy discovery could not read directory: ${current}: ${error.message}`, 1);
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        visit(fullPath);
      }

      if (entry.isFile()) {
        files.push(path.resolve(fullPath));
      }

      if (entry.isSymbolicLink()) {
        fail(`legacy discovery found symlink: ${fullPath}`, 1);
      }
    }
  };

  visit(directory);

  return files.toSorted();
};
