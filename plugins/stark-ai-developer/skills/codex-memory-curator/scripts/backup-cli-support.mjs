import fs from "node:fs";

const testCheckpointName = process.env.AGENT_MEMORY_CURATOR_TEST_CHECKPOINT;
let testCheckpointOccurrences = 0;

export const usage = function usage(manifestName) {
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
};

export const fail = function fail(message, code = 2) {
  fs.writeSync(2, `Error: ${message}\n`);
  process.exit(code);
};

export const output = function output(message) {
  fs.writeSync(1, `${message}\n`);
};

const checkpointOccurrence = function checkpointOccurrence() {
  const configured = process.env.AGENT_MEMORY_CURATOR_TEST_CHECKPOINT_OCCURRENCE ?? "1";
  const decimal = /^\s*(?<prefix>[+-]?[0-9]+)/u.exec(configured);
  const occurrence = Number(decimal?.groups.prefix);

  if (!Number.isSafeInteger(occurrence) || occurrence < 1) {
    throw new Error("test checkpoint occurrence must be a positive integer");
  }

  return occurrence;
};

export const testCheckpoint = function testCheckpoint(name) {
  if (testCheckpointName !== name) {
    return;
  }

  if (process.env.NODE_ENV !== "test") {
    throw new Error("test checkpoints require NODE_ENV=test");
  }

  testCheckpointOccurrences += 1;

  const requestedOccurrence = checkpointOccurrence();

  if (testCheckpointOccurrences !== requestedOccurrence) {
    return;
  }

  fs.writeSync(2, `TEST_CHECKPOINT:${name}\n`);
  const resume = Buffer.alloc(1);

  if (fs.readSync(0, resume, 0, 1, null) !== 1 || resume[0] !== 0x63) {
    throw new Error(`test checkpoint did not receive continue byte: ${name}`);
  }
};
