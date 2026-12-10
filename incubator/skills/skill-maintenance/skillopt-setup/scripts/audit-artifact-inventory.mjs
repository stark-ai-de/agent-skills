import fs from "node:fs";
import path from "node:path";

const skipDirs = new Set([".git", ".venv", "node_modules", "__pycache__"]);
const MAX_STAT_ENTRIES = 20_000;
const MAX_WALK_ENTRIES = 20_000;
const MAX_OUTPUT_ENTRIES = 100_000;
const MAX_RUN_DIRECTORIES = 4096;

const exists = fs.existsSync;

const rel = function rel(root, file) {
  return path.relative(root, file).replaceAll("\\", "/") || ".";
};

const directoryEntries = function* directoryEntries(directory) {
  const handle = fs.opendirSync(directory);

  try {
    let entry = handle.readSync();

    while (entry !== null) {
      yield entry;
      entry = handle.readSync();
    }
  } finally {
    handle.closeSync();
  }
};

export const statDir = function statDir(dir, depth = 0, maxDepth = 4) {
  const stats = {
    exists: exists(dir),
    files: 0,
    directories: 0,
    bytes: 0,
    skipped_directories: [],
    entries_scanned: 0,
    scan_limit_reached: false,
  };

  if (!stats.exists) {
    return stats;
  }

  const visit = function visit(current, currentDepth) {
    if (currentDepth > maxDepth || stats.scan_limit_reached) {
      return;
    }

    for (const entry of directoryEntries(current)) {
      stats.entries_scanned += 1;

      if (stats.entries_scanned > MAX_STAT_ENTRIES) {
        stats.scan_limit_reached = true;

        return;
      }

      const full = path.join(current, entry.name);

      if (entry.isDirectory()) {
        stats.directories += 1;

        if (skipDirs.has(entry.name)) {
          stats.skipped_directories.push(rel(dir, full));
          continue;
        }

        visit(full, currentDepth + 1);
      } else if (entry.isFile()) {
        stats.files += 1;
        stats.bytes += fs.statSync(full).size;
      }
    }
  };

  visit(dir, depth);
  stats.skipped_directories = [...new Set(stats.skipped_directories)].toSorted();

  return stats;
};

const walk = function walk(dir, options = {}) {
  if (!exists(dir)) {
    return [];
  }

  const maxFiles = options.maxFiles || 1000;
  const maxEntries = options.maxEntries || MAX_WALK_ENTRIES;
  const maxDepth = options.maxDepth || 8;
  const files = [];
  let entries = 0;

  const canVisit = (depth) =>
    files.length < maxFiles && entries < maxEntries && !(depth > maxDepth);

  const fileLimitReached = (entry, full) => entry.isFile() && files.push(full) >= maxFiles;

  const visit = function visit(current, depth) {
    if (!canVisit(depth)) {
      return;
    }

    for (const entry of directoryEntries(current)) {
      entries += 1;

      if (entries > maxEntries) {
        return;
      }

      const full = path.join(current, entry.name);

      if (entry.isDirectory() && !skipDirs.has(entry.name)) {
        visit(full, depth + 1);
        continue;
      }

      if (fileLimitReached(entry, full)) {
        return;
      }
    }
  };

  visit(dir, 0);

  return files;
};

const runSummaryFile = function runSummaryFile(outputs, name) {
  const summary = path.join(outputs, name, "summary.json");

  try {
    const stat = fs.lstatSync(summary);

    return stat.isFile() && !stat.isSymbolicLink() ? summary : null;
  } catch {
    return null;
  }
};

const scanRunDirectories = function scanRunDirectories(outputs, result) {
  for (const entry of directoryEntries(outputs)) {
    result.entries_scanned += 1;

    if (result.entries_scanned > MAX_OUTPUT_ENTRIES) {
      return true;
    }

    if (!entry.isDirectory() || skipDirs.has(entry.name)) {
      continue;
    }

    result.run_directories_scanned += 1;

    if (result.run_directories_scanned > MAX_RUN_DIRECTORIES) {
      return true;
    }

    const summary = runSummaryFile(outputs, entry.name);

    if (summary) {
      result.files.push(summary);
    }
  }

  return false;
};

export const discoverRunSummaries = function discoverRunSummaries(outputs) {
  const result = {
    files: [],
    entries_scanned: 0,
    run_directories_scanned: 0,
    scan_limit_reached: false,
    layout: "outputs/<run-directory>/summary.json",
  };

  if (!exists(outputs)) {
    return result;
  }

  result.scan_limit_reached = scanRunDirectories(outputs, result);
  result.files = result.files.toSorted();

  return result;
};

export const listFiles = function listFiles(dir) {
  return walk(dir, { maxFiles: 5000 })
    .map((file) => rel(dir, file))
    .filter((file) => !file.endsWith(".pyc"))
    .toSorted();
};
