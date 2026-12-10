import fs from "node:fs";
import path from "node:path";

export const readStats = function readStats(value) {
  try {
    return fs.statSync(value);
  } catch {
    return null;
  }
};

export const isDirectory = (value) => readStats(value)?.isDirectory() ?? false;

export const readText = function readText(file) {
  try {
    return fs.readFileSync(file, "utf-8");
  } catch {
    return null;
  }
};

const readDirectory = function readDirectory(directory) {
  try {
    return fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
};

const visit = function visit(current, depth, files, options) {
  const { maxDepth, ignoredDirectories, predicate } = options;

  for (const entry of readDirectory(current)) {
    const fullPath = path.join(current, entry.name);
    const childDepth = depth + 1;

    if (entry.isFile() && childDepth <= maxDepth && predicate(fullPath)) {
      files.push(fullPath);
    } else if (
      entry.isDirectory() &&
      childDepth < maxDepth &&
      !ignoredDirectories.has(entry.name)
    ) {
      visit(fullPath, childDepth, files, options);
    }
  }
};

export const walkFiles = function walkFiles(
  directory,
  { maxDepth = Infinity, ignoredDirectories = new Set(), predicate = () => true } = {},
) {
  const files = [];
  visit(directory, 0, files, { maxDepth, ignoredDirectories, predicate });

  return files.toSorted();
};
