import fs from "node:fs";
import { scanAnchoredBackupTree } from "./backup-tree-reconciliation.mjs";
import { visitScrubDirectory } from "./backup-directory-entry.mjs";
import { sameIdentity, statIdentity } from "./backup-write-verification.mjs";
import { secureOpenFlags } from "./backup-path-security.mjs";

const overwriteBackupBytes = (descriptor, size) => {
  const zeroes = Buffer.alloc(64 * 1024);
  let position = 0;

  while (position < size) {
    const length = Math.min(zeroes.length, size - position);
    const written = fs.writeSync(descriptor, zeroes, 0, length, position);

    if (written === 0) {
      throw new Error("scrub made no write progress");
    }

    position += written;
  }
};

const scrubOwnedLeaf = (name, before) => {
  let descriptor;

  try {
    descriptor = fs.openSync(name, secureOpenFlags(fs.constants.O_RDWR, "backup scrub"));
    const opened = fs.fstatSync(descriptor, { bigint: true });

    if (!sameIdentity(before, opened)) {
      throw new Error("scrub leaf identity changed");
    }

    overwriteBackupBytes(descriptor, Number(opened.size));

    fs.fsyncSync(descriptor);
    fs.ftruncateSync(descriptor, 0);
    fs.fsyncSync(descriptor);
    const scrubbed = fs.fstatSync(descriptor, { bigint: true });

    if (!sameIdentity(opened, scrubbed) || scrubbed.size !== 0n) {
      throw new Error("scrub verification failed");
    }
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }

  const after = fs.lstatSync(name, { bigint: true });

  if (!sameIdentity(before, after)) {
    throw new Error("scrub leaf changed before unlink");
  }

  fs.unlinkSync(name);
};

const scrubTaskOwnedFiles = function scrubTaskOwnedFiles(taskOwnedFiles) {
  const ownedIdentities = new Set(
    [...taskOwnedFiles.values()].map((observation) => observation.identity),
  );

  const sensitiveHashes = new Set(
    taskOwnedFiles
      .values()
      .filter((observation) => observation.size > 0)
      .map((observation) => observation.sha256),
  );

  const visit = function visit() {
    const parentStat = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const before = fs.lstatSync(entry.name, { bigint: true });

      if (before.isSymbolicLink()) {
        continue;
      }

      if (before.isDirectory()) {
        visitScrubDirectory(entry.name, { before, parentStat }, visit);

        continue;
      }

      if (!before.isFile() || !ownedIdentities.has(statIdentity(before))) {
        continue;
      }

      scrubOwnedLeaf(entry.name, before);
    }
  };

  visit();
  const remaining = scanAnchoredBackupTree();

  for (const file of remaining.files.values()) {
    if (ownedIdentities.has(file.identity) || sensitiveHashes.has(file.sha256)) {
      throw new Error("sensitive task-owned payload remained after scrub");
    }
  }
};

export const recoverBackupFailure = (error, { backup, taskOwnedFiles, returnToRoot }) => {
  if (!backup) {
    return error;
  }

  try {
    returnToRoot();
    scrubTaskOwnedFiles(taskOwnedFiles);

    return error;
  } catch (scrubError) {
    return new Error(`${error.message}; anchored scrub failed: ${scrubError.message}`);
  }
};
