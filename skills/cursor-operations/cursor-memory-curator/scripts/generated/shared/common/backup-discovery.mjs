import fs from "node:fs";
import path from "node:path";
import { sourceAccess } from "./backup-runtime.mjs";
import { fail } from "./backup-cli-support.mjs";
import { ignoredDirectories } from "./workspace-files.mjs";

const discoveryRoot = function discoveryRoot(directory, profile) {
  try {
    return sourceAccess.inspectPath(directory, "legacy discovery", {
      allowMissing: profile !== "codex",
    });
  } catch (error) {
    fail(error.message, 1);
  }
};

const readDiscoveryDirectory = function readDiscoveryDirectory(directory) {
  sourceAccess.requireReadableDirectory(directory, "legacy discovery directory");

  try {
    return fs.readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    fail(`legacy discovery could not read directory: ${directory}: ${error.message}`, 1);
  }
};

const skipSymlink = function skipSymlink(entry, fullPath, ignored) {
  if (!entry.isSymbolicLink()) {
    return false;
  }

  if (!ignored) {
    fail(`legacy discovery found symlink: ${fullPath}`, 1);
  }

  return true;
};

const ignoredEntry = (name, profile) =>
  profile !== "codex" &&
  (ignoredDirectories.has(name) || name.startsWith(`.${profile}-context.backup.`));

const visit = function visit(current, files, predicate, profile) {
  for (const entry of readDiscoveryDirectory(current)) {
    const fullPath = path.join(current, entry.name);
    const ignored = ignoredEntry(entry.name, profile);

    if (skipSymlink(entry, fullPath, ignored)) {
      continue;
    }

    if (entry.isDirectory()) {
      if (!ignored) {
        visit(fullPath, files, predicate, profile);
      }
    } else if (entry.isFile() && predicate(fullPath)) {
      files.push(path.resolve(fullPath));
    }
  }
};

export const walkBackupFiles = function walkBackupFiles(
  directory,
  profile,
  predicate = () => true,
) {
  if (!directory) {
    return [];
  }

  const stat = discoveryRoot(directory, profile);

  if (!stat) {
    return [];
  }

  if (!stat.isDirectory()) {
    fail(`legacy discovery root must be a directory: ${directory}`, 1);
  }

  const files = [];
  visit(directory, files, predicate, profile);

  return files.toSorted();
};
