import { walkBackupFiles } from "./generated/shared/common/backup-discovery.mjs";
import { planBackup, writeBackup } from "./generated/shared/common/backup-operation.mjs";
import { parseBackupArguments } from "./generated/shared/common/backup-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import { fail } from "./generated/shared/common/backup-cli-support.mjs";
import { isWithin } from "./generated/shared/common/containment.mjs";
import { sanitizeSegment } from "./generated/shared/common/cli-paths.mjs";
import { sourceAccess } from "./generated/shared/common/backup-runtime.mjs";

const {
  inspectPath,
  openStableRegularFile,
  requireReadableDirectory,
  requireReadableRegularFile,
  isLegacyRegularFile,
} = sourceAccess;
const manifestName = "backup-manifest.json";

function usage() {
  fs.writeSync(
    1,
    `Usage: backup-cursor-context.mjs [--repo PATH] [--memory-bank PATH] [--backup-root PATH --backup-root-alias NAME] [--include PATH ...]

Create a no-clobber backup of Cursor context files.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --memory-bank PATH  Discover this readable regular file or directory in legacy mode.
                      May be passed more than once.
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
files are copied. With no --include, legacy mode discovers the established Cursor
context surfaces and any --memory-bank inputs. Explicit discovery roots must exist
and be readable. Legacy discovery rejects symlinks, symlinked parents, and directory
traversal errors before backup-root creation. By default, backups use a deterministic
per-repository root below XDG_STATE_HOME (or the user's portable local-state
directory). The script rejects any default or explicit backup root inside a Git
worktree before copying. It atomically creates
.cursor-context.backup.<timestamp>.<suffix>, never overwrites a file, and writes
${manifestName} with size and SHA-256 evidence. It does not edit or delete context
files.\n`,
  );
}

const parseArgs = function parseArgs() {
  const options = parseBackupArguments({
    usage,
    resolvePath: (value) => path.resolve(value),
    defaults: { memoryBanks: [] },
    values: [["--memory-bank", ["memoryBanks"]]],
  });

  return { ...options, memoryBanks: options.memoryBanks.map((bank) => path.resolve(bank)) };
};

function requireReadableFileOrDirectory(value, label) {
  try {
    const stat = inspectPath(value, label);
    if (!stat.isFile() && !stat.isDirectory()) {
      throw new Error(`${label} must name an existing regular file or directory: ${value}`);
    }
    fs.accessSync(
      value,
      stat.isDirectory() ? fs.constants.R_OK | fs.constants.X_OK : fs.constants.R_OK,
    );
    if (stat.isFile()) {
      const opened = openStableRegularFile(value, label);
      fs.closeSync(opened.descriptor);
    }
    return stat;
  } catch (error) {
    fail(error.message, 1);
  }
}

const walk = (directory, predicate) => walkBackupFiles(directory, "cursor", predicate);

function collectProjectFiles(repo) {
  return [
    ...walk(path.join(repo, ".cursor", "rules")),
    path.join(repo, ".cursorrules"),
    ...walk(repo, (file) => path.basename(file) === "AGENTS.md"),
  ];
}

function describeMemoryBanks(inputs) {
  return [...new Set(inputs.map((item) => path.resolve(item)))].sort().map((input, index) => {
    const stat = requireReadableFileOrDirectory(input, "--memory-bank");
    if (stat.isFile()) {
      return {
        files: [input],
        index,
        input,
        kind: "file",
        ownerName: path.basename(path.dirname(input)),
      };
    }
    return {
      files: walk(input),
      index,
      input,
      kind: "directory",
      ownerName: path.basename(input),
    };
  });
}

function bankOwns(descriptor, file) {
  return descriptor.kind === "file" ? descriptor.input === file : isWithin(descriptor.input, file);
}

function bankRelativePath(descriptor, file) {
  return descriptor.kind === "file" ? path.basename(file) : path.relative(descriptor.input, file);
}

const {
  backupRoot: requestedBackupRoot,
  backupRootAlias,
  includePaths,
  memoryBanks,
  repo,
} = parseArgs();
const exactMode = includePaths.length > 0;

requireReadableDirectory(repo, "repo path");
for (const file of includePaths) {
  requireReadableRegularFile(file, "--include");
}

const bankDescriptors = exactMode ? [] : describeMemoryBanks(memoryBanks);
const files = exactMode
  ? includePaths
  : [
      ...collectProjectFiles(repo),
      ...bankDescriptors.flatMap((descriptor) => descriptor.files),
    ].filter((file) => isLegacyRegularFile(file));
if (files.length === 0) fail("No Cursor context files found to back up.", 1);

const plan = planBackup(files, exactMode, (file) => {
  if (isWithin(repo, file)) return path.relative(repo, file);

  const owner = bankDescriptors
    .filter((descriptor) => bankOwns(descriptor, file))
    .sort((left, right) => right.input.length - left.input.length || left.index - right.index)[0];
  if (!owner) fail(`discovered Cursor context escaped its configured roots: ${file}`, 1);
  return path.join(
    "external-memory-bank",
    `${String(owner.index + 1).padStart(3, "0")}-${sanitizeSegment(owner.ownerName)}`,
    bankRelativePath(owner, file),
  );
});
writeBackup(plan, {
  runtime: "cursor",
  repo,
  identity: repo,
  requestedBackupRoot,
  backupRootAlias,
  exactMode,
});
