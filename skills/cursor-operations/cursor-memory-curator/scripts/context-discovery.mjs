import fs from "node:fs";
import path from "node:path";

export const isDirectory = function isDirectory(value) {
  try {
    return fs.statSync(value).isDirectory();
  } catch {
    return false;
  }
};

export const isFile = function isFile(value) {
  try {
    return fs.statSync(value).isFile();
  } catch {
    return false;
  }
};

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

const walk = function walk(dir, predicate = () => true) {
  const files = [];

  const visit = function visit(current) {
    let entries;

    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        if (!ignoredDirectories.has(entry.name)) {
          visit(fullPath);
        }
      } else if (entry.isFile() && predicate(fullPath)) {
        files.push(fullPath);
      }
    }
  };

  if (isDirectory(dir)) {
    visit(dir);
  }

  return files.toSorted();
};

export const collectMemoryBankFiles = function collectMemoryBankFiles(inputPath) {
  const fullPath = path.resolve(inputPath);

  if (isFile(fullPath)) {
    return [fullPath];
  }

  return isDirectory(fullPath) ? walk(fullPath) : [];
};

export const collectProjectRuleFiles = function collectProjectRuleFiles(repo) {
  const rulesDir = path.join(repo, ".cursor", "rules");

  return walk(rulesDir, (file) => /\.(?:mdc|md)$/iu.test(file));
};

export const collectAgentsFiles = function collectAgentsFiles(repo) {
  return walk(repo, (file) => path.basename(file) === "AGENTS.md");
};
