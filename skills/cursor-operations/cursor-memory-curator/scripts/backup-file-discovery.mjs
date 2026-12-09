import fs from "node:fs";
import path from "node:path";

const ignoredDirectories = new Set([
  ".git",
  ".hg",
  ".svn",
  ".next",
  ".turbo",
  "dist",
  "build",
  "coverage",
  "node_modules",
]);

const discoveryRoot = function discoveryRoot(directory, { inspectPath, fail }) {
  try {
    return inspectPath(directory, "legacy discovery", { allowMissing: true });
  } catch (error) {
    fail(error.message, 1);
  }
};

const readDiscoveryDirectory = function readDiscoveryDirectory(
  directory,
  { requireReadableDirectory, fail },
) {
  requireReadableDirectory(directory, "legacy discovery directory");

  try {
    return fs.readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    fail(`legacy discovery could not read directory: ${directory}: ${error.message}`, 1);
  }
};

const skipSymlink = function skipSymlink(entry, fullPath, ignored, fail) {
  if (!entry.isSymbolicLink()) {
    return false;
  }

  if (!ignored) {
    fail(`legacy discovery found symlink: ${fullPath}`, 1);
  }

  return true;
};

const visit = function visit(current, files, predicate, context) {
  for (const entry of readDiscoveryDirectory(current, context)) {
    const fullPath = path.join(current, entry.name);

    const ignored =
      ignoredDirectories.has(entry.name) || entry.name.startsWith(".cursor-context.backup.");

    if (skipSymlink(entry, fullPath, ignored, context.fail)) {
      continue;
    }

    if (entry.isDirectory()) {
      if (!ignored) {
        visit(fullPath, files, predicate, context);
      }
    } else if (entry.isFile() && predicate(fullPath)) {
      files.push(path.resolve(fullPath));
    }
  }
};

const walkFiles = function walkFiles(directory, predicate, context) {
  if (!directory) {
    return [];
  }

  const stat = discoveryRoot(directory, context);

  if (!stat) {
    return [];
  }

  if (!stat.isDirectory()) {
    context.fail(`legacy discovery root must be a directory: ${directory}`, 1);
  }

  const files = [];

  visit(directory, files, predicate, context);

  return files.toSorted();
};

export const createBackupDiscovery = function createBackupDiscovery(context) {
  const walk = (directory, predicate = () => true) => walkFiles(directory, predicate, context);

  return {
    walk,
    collectProjectFiles: (repo) => [
      ...walk(path.join(repo, ".cursor", "rules")),
      path.join(repo, ".cursorrules"),
      ...walk(repo, (file) => path.basename(file) === "AGENTS.md"),
    ],
  };
};
