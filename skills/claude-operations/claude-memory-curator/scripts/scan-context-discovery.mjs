import fs from "node:fs";
import path from "node:path";
import { isDirectory, isFile, walk } from "./memory-source-discovery.mjs";
import { expandHome } from "./scan-cli-options.mjs";

export const collectUserFiles = function collectUserFiles(claudeHome) {
  return [
    path.join(claudeHome, "CLAUDE.md"),
    path.join(claudeHome, "settings.json"),
    ...walk(path.join(claudeHome, "rules"), (file) => file.endsWith(".md")),
  ];
};

export const managedPolicyFiles = function managedPolicyFiles() {
  const baseDirs = [
    "/etc/claude-code",
    "/Library/Application Support/ClaudeCode",
    "C:\\Program Files\\ClaudeCode",
  ];

  const files = [];

  for (const dir of baseDirs) {
    files.push(
      path.join(dir, "CLAUDE.md"),
      path.join(dir, "managed-settings.json"),
      ...walk(path.join(dir, "managed-settings.d"), (file) => file.endsWith(".json")),
    );
  }

  return files.filter((file) => isFile(file));
};

export const collectMemoryFiles = function collectMemoryFiles(memoryDir) {
  return !memoryDir || !isDirectory(memoryDir)
    ? []
    : walk(memoryDir, (file) => file.endsWith(".md"));
};

const readJson = function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
};

export const configuredAutoMemory = function configuredAutoMemory(repo, claudeHome) {
  const files = [
    path.join(claudeHome, "settings.json"),
    path.join(repo, ".claude", "settings.json"),
    path.join(repo, ".claude", "settings.local.json"),
    ...managedPolicyFiles().filter((file) => path.basename(file) !== "CLAUDE.md"),
  ].filter((file) => isFile(file));

  for (const file of files.toReversed()) {
    const data = readJson(file);

    const directory = data?.autoMemoryDirectory;

    if (
      Object.getPrototypeOf(directory ?? false) === String.prototype &&
      directory === String(directory)
    ) {
      return expandHome(directory);
    }
  }

  return null;
};

export const derivedMemoryCandidate = function derivedMemoryCandidate(repo, claudeHome) {
  const slug = repo.replace(/^[\\/]+/u, "").replaceAll(/[:\\/]+/gu, "-");

  return path.join(claudeHome, "projects", slug, "memory");
};
