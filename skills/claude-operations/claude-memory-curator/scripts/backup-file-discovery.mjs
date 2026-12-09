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
      ignoredDirectories.has(entry.name) || entry.name.startsWith(".claude-context.backup.");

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

const collectProjectFiles = function collectProjectFiles(repo, walk) {
  return [
    path.join(repo, "CLAUDE.md"),
    path.join(repo, ".claude", "CLAUDE.md"),
    path.join(repo, "CLAUDE.local.md"),
    path.join(repo, ".claude", "settings.json"),
    path.join(repo, ".claude", "settings.local.json"),
    ...walk(path.join(repo, ".claude", "rules")),
    ...walk(repo, (file) => {
      const name = path.basename(file);

      return name === "CLAUDE.md" || name === "CLAUDE.local.md";
    }),
  ];
};

const collectUserFiles = function collectUserFiles(claudeHome, walk) {
  return [
    path.join(claudeHome, "CLAUDE.md"),
    path.join(claudeHome, "settings.json"),
    ...walk(path.join(claudeHome, "rules")),
  ];
};

export const discoverBackupFiles = function discoverBackupFiles(
  { repo, claudeHome, memoryDir },
  context,
) {
  const walk = (directory, predicate = () => true) => walkFiles(directory, predicate, context);

  return [
    ...collectProjectFiles(repo, walk),
    ...collectUserFiles(claudeHome, walk),
    ...walk(memoryDir),
  ].filter((file) => context.isLegacyRegularFile(file));
};
