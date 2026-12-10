import {
  projectCandidates,
  userCandidates,
  derivedMemoryCandidate,
} from "./claude-context-paths.mjs";
import { walkBackupFiles } from "./lib/shared/common/backup-discovery.mjs";
import { planBackup, writeBackup } from "./lib/shared/common/backup-operation.mjs";
import { parseBackupArguments } from "./lib/shared/common/backup-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import { fail } from "./lib/shared/common/backup-cli-support.mjs";
import { isWithin } from "./lib/shared/common/containment.mjs";
import { expandHome } from "./lib/shared/common/cli-paths.mjs";
import { sourceAccess } from "./lib/shared/common/backup-runtime.mjs";
import os from "node:os";

const {
  requireReadableDirectory,
  requireReadableRegularFile,
  readableDirectoryIfPresent,
  isLegacyRegularFile,
  readStablePath,
} = sourceAccess;
const manifestName = "backup-manifest.json";

function usage() {
  fs.writeSync(
    1,
    `Usage: backup-claude-memory.mjs [--repo PATH] [--claude-home PATH] [--memory-dir PATH] [--backup-root PATH --backup-root-alias NAME] [--include PATH ...]

Create a no-clobber backup of Claude Code memory and instruction files.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --claude-home PATH  Use PATH instead of ~/.claude.
  --memory-dir PATH   Discover this readable directory in legacy mode; it must exist.
  --backup-root PATH  Store backups below this directory instead of the deterministic
                      per-repository user state directory. The root must be outside
                      the target and every other Git worktree.
  --backup-root-alias NAME
                      Required with --backup-root. Use a stable, non-sensitive name
                      for portable recovery records; path separators are rejected.
  --include PATH      Back up one exact regular file. May be passed more than once.
                      Globs, directories, symlinks, and symlinked parents are rejected.
  -h, --help          Show this help.

One or more --include values select exact mode: only the deduplicated explicit
files are copied. With no --include, legacy mode discovers the established Claude
context surfaces. Explicit discovery roots must exist and be readable. Legacy
discovery rejects symlinks, symlinked parents, and directory traversal errors.
Invalid settings JSON fails before backup-root creation. A present
autoMemoryDirectory that is not a non-empty string also fails before root creation.
By default, backups use a deterministic per-repository root below XDG_STATE_HOME (or
the user's portable local-state directory). The script rejects any default or
explicit backup root inside a Git worktree before copying.
It atomically creates .claude-context.backup.<timestamp>.<suffix>, never overwrites
a file, and writes ${manifestName} with size and SHA-256 evidence. Managed policy
files are not discovered. The script does not edit or delete context files.\n`,
  );
}

const parseArgs = function parseArgs() {
  const options = parseBackupArguments({
    usage,
    defaults: { claudeHome: path.join(os.homedir(), ".claude"), explicitMemoryDir: null },
    values: [
      ["--claude-home", ["claudeHome"]],
      ["--memory-dir", ["explicitMemoryDir"]],
    ],
  });

  return {
    ...options,
    claudeHome: expandHome(options.claudeHome),
    claudeHomeWasExplicit: options.suppliedOptions.has("--claude-home"),
    explicitMemoryDir: options.explicitMemoryDir ? expandHome(options.explicitMemoryDir) : null,
  };
};

const walk = (directory, predicate) => walkBackupFiles(directory, "claude", predicate);

function collectProjectFiles(repo) {
  return [
    ...projectCandidates(repo),
    ...walk(path.join(repo, ".claude", "rules")),
    ...walk(repo, (file) => {
      const name = path.basename(file);
      return name === "CLAUDE.md" || name === "CLAUDE.local.md";
    }),
  ];
}

function collectUserFiles(claudeHome) {
  return [...userCandidates(claudeHome), ...walk(path.join(claudeHome, "rules"))];
}

function readSettingsJson(file) {
  let data;
  try {
    data = JSON.parse(readStablePath(file, "Claude settings").toString("utf8"));
  } catch (error) {
    fail(`could not parse Claude settings JSON: ${file}: ${error.message}`, 1);
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    fail(`Claude settings JSON must contain an object: ${file}`, 1);
  }
  return data;
}

function configuredAutoMemory(repo, claudeHome) {
  const settings = [
    path.join(claudeHome, "settings.json"),
    path.join(repo, ".claude", "settings.json"),
    path.join(repo, ".claude", "settings.local.json"),
  ]
    .filter((file) => isLegacyRegularFile(file))
    .map((file) => ({ data: readSettingsJson(file), file }));

  for (const { data, file } of settings.reverse()) {
    if (!Object.hasOwn(data, "autoMemoryDirectory")) continue;
    if (typeof data.autoMemoryDirectory !== "string") {
      fail(`configured autoMemoryDirectory must be a string: ${file}`, 1);
    }
    const configured = data.autoMemoryDirectory.trim();
    if (!configured) {
      fail(`configured autoMemoryDirectory must be a non-empty path: ${file}`, 1);
    }
    return expandHome(configured);
  }
  return null;
}

const {
  backupRoot: requestedBackupRoot,
  backupRootAlias,
  claudeHome,
  claudeHomeWasExplicit,
  explicitMemoryDir,
  includePaths,
  repo,
} = parseArgs();
const exactMode = includePaths.length > 0;

requireReadableDirectory(repo, "repo path");
for (const file of includePaths) {
  requireReadableRegularFile(file, "--include");
}

let memoryDir = null;
if (!exactMode) {
  if (claudeHomeWasExplicit) requireReadableDirectory(claudeHome, "--claude-home");
  if (explicitMemoryDir) {
    requireReadableDirectory(explicitMemoryDir, "--memory-dir");
    memoryDir = explicitMemoryDir;
  } else {
    const configuredMemoryDir = configuredAutoMemory(repo, claudeHome);
    if (configuredMemoryDir) {
      requireReadableDirectory(configuredMemoryDir, "configured auto-memory directory");
      memoryDir = configuredMemoryDir;
    } else {
      memoryDir = readableDirectoryIfPresent(
        derivedMemoryCandidate(repo, claudeHome),
        "derived auto-memory directory",
      );
    }
  }
}

const files = exactMode
  ? includePaths
  : [...collectProjectFiles(repo), ...collectUserFiles(claudeHome), ...walk(memoryDir)].filter(
      (file) => isLegacyRegularFile(file),
    );
if (files.length === 0) fail("No Claude context files found to back up.", 1);

const plan = planBackup(files, exactMode, (file) => {
  if (isWithin(repo, file)) return path.relative(repo, file);
  if (isWithin(claudeHome, file)) {
    return path.join("user-claude-home", path.relative(claudeHome, file));
  }
  if (memoryDir && isWithin(memoryDir, file)) {
    return path.join("auto-memory", path.relative(memoryDir, file));
  }
  fail(`discovered Claude context escaped its configured roots: ${file}`, 1);
});
writeBackup(plan, {
  runtime: "claude",
  repo,
  identity: repo,
  requestedBackupRoot,
  backupRootAlias,
  exactMode,
});
