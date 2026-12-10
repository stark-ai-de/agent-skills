import { walkBackupFiles } from "./generated/shared/common/backup-discovery.mjs";
import { planBackup, writeBackup } from "./generated/shared/common/backup-operation.mjs";
import { parseBackupArguments } from "./generated/shared/common/backup-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import { fail } from "./generated/shared/common/backup-cli-support.mjs";
import { defaultBackupRoot } from "./generated/shared/common/backup-locations.mjs";
import { isWithin } from "./generated/shared/common/containment.mjs";
import { expandHome } from "./generated/shared/common/cli-paths.mjs";
import { sourceAccess } from "./generated/shared/common/backup-runtime.mjs";
import os from "node:os";

const { requireReadableDirectory, requireReadableRegularFile, rejectBackupRootWithinMemories } =
  sourceAccess;
const manifestName = "backup-manifest.json";

function usage() {
  fs.writeSync(
    1,
    `Usage: backup-memories.mjs [--repo PATH] [--codex-home PATH] [--backup-root PATH --backup-root-alias NAME] [--include PATH ...]

Create a no-clobber backup of Codex memory files.

Options:
  --repo PATH        Identify the target repository instead of the current directory.
  --codex-home PATH  Use PATH instead of CODEX_HOME or ~/.codex.
  --backup-root PATH Store backups below this directory instead of the deterministic
                     per-Codex-home user state directory. The root must be outside
                     the Codex memories tree, the target, and every other Git
                     worktree.
  --backup-root-alias NAME
                     Required with --backup-root. Use a stable, non-sensitive name
                     for portable recovery records; path separators are rejected.
  --include PATH     Back up one exact regular file. May be passed more than once.
                     Globs, directories, symlinks, and symlinked parents are rejected.
  -h, --help         Show this help.

One or more --include values select exact mode: only the deduplicated explicit
files are copied. With no --include, legacy mode discovers ~/.codex/memories.
All selected paths must be readable. Legacy discovery rejects symlinks, symlinked
parents, and directory traversal errors before backup-root creation. By default,
backups use a deterministic per-Codex-home root below XDG_STATE_HOME (or the user's
portable local-state directory). The script rejects any default or explicit backup
root equal to or inside the resolved Codex memories tree, including through a
symlink alias, before discovery can include it or any directory is created. It also
rejects roots inside a Git worktree before copying. It atomically creates
memories.backup.<timestamp>.<suffix>, never overwrites a file, and writes
${manifestName} with size and SHA-256 evidence. It does not edit or delete memory
files.\n`,
  );
}

const parseArgs = function parseArgs() {
  const options = parseBackupArguments({
    usage,
    defaults: { codexHome: process.env.CODEX_HOME || path.join(os.homedir(), ".codex") },
    values: [["--codex-home", ["codexHome"]]],
  });

  return { ...options, codexHome: expandHome(options.codexHome) };
};

const {
  backupRoot: requestedBackupRoot,
  backupRootAlias,
  codexHome,
  includePaths,
  repo,
} = parseArgs();
const memoriesDir = path.join(codexHome, "memories");
const exactMode = includePaths.length > 0;

requireReadableDirectory(repo, "repo path");

for (const file of includePaths) {
  requireReadableRegularFile(file, "--include");
}

if (!exactMode) {
  requireReadableDirectory(codexHome, "Codex home");
  requireReadableDirectory(memoriesDir, "legacy memories directory");
}

const backupRootCandidate = requestedBackupRoot ?? defaultBackupRoot("codex", codexHome);
rejectBackupRootWithinMemories(backupRootCandidate, memoriesDir);

const files = exactMode ? includePaths : walkBackupFiles(memoriesDir, "codex");
if (files.length === 0) fail("No Codex memory files found to back up.", 1);

const plan = planBackup(files, exactMode, (file) => {
  const relative = path.relative(memoriesDir, file);
  if (!isWithin(memoriesDir, file)) fail(`discovered memory escaped memories root: ${file}`, 1);
  return path.join("memories", relative);
});
writeBackup(plan, {
  runtime: "codex",
  repo,
  identity: codexHome,
  requestedBackupRoot,
  backupRootAlias,
  exactMode,
  backupRootCandidate,
  forbiddenPhysicalRoot: memoriesDir,
});
