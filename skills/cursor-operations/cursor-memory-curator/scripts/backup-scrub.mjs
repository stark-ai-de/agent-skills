import fs from "node:fs";
import path from "node:path";
import { scanAnchoredBackupTree } from "./backup-tree-reconciliation.mjs";

const zeroDescriptor = function zeroDescriptor(descriptor, size) {
  const zeroes = Buffer.alloc(64 * 1024);
  let position = 0;

  while (position < Number(size)) {
    const length = Math.min(zeroes.length, Number(size) - position);
    const written = fs.writeSync(descriptor, zeroes, 0, length, position);

    if (written === 0) {
      throw new Error("scrub made no write progress");
    }

    position += written;
  }

  fs.fsyncSync(descriptor);
  fs.ftruncateSync(descriptor, 0);
  fs.fsyncSync(descriptor);
};

const scrubLeaf = function scrubLeaf(entry, before, { secureOpenFlags, sameIdentity }) {
  let descriptor;

  try {
    descriptor = fs.openSync(entry.name, secureOpenFlags(fs.constants.O_RDWR, "backup scrub"));
    const opened = fs.fstatSync(descriptor, { bigint: true });

    if (!sameIdentity(before, opened)) {
      throw new Error("scrub leaf identity changed");
    }

    zeroDescriptor(descriptor, opened.size);
    const scrubbed = fs.fstatSync(descriptor, { bigint: true });

    if (!sameIdentity(opened, scrubbed) || scrubbed.size !== 0n) {
      throw new Error("scrub verification failed");
    }
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }

  const after = fs.lstatSync(entry.name, { bigint: true });

  if (!sameIdentity(before, after)) {
    throw new Error("scrub leaf changed before unlink");
  }

  fs.unlinkSync(entry.name);
};

const scrubDirectory = function scrubDirectory(name, before, parentStat, { sameIdentity, visit }) {
  const childPath = path.resolve(name);
  process.chdir(name);

  try {
    const current = fs.statSync(".", { bigint: true });

    if (
      !sameIdentity(before, current) ||
      !sameIdentity(current, fs.lstatSync(childPath, { bigint: true }))
    ) {
      throw new Error(`scrub directory identity changed: ${childPath}`);
    }

    visit();
  } finally {
    process.chdir("..");
  }

  if (!sameIdentity(parentStat, fs.statSync(".", { bigint: true }))) {
    throw new Error("scrub parent identity changed");
  }
};

export const scrubTaskOwnedFiles = function scrubTaskOwnedFiles(taskOwnedFiles, checks) {
  const ownedIdentities = new Set();
  const sensitiveHashes = new Set();

  for (const observation of taskOwnedFiles.values()) {
    ownedIdentities.add(observation.identity);

    if (observation.size > 0) {
      sensitiveHashes.add(observation.sha256);
    }
  }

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
        scrubDirectory(entry.name, before, parentStat, {
          sameIdentity: checks.sameIdentity,
          visit,
        });
        continue;
      }

      if (before.isFile() && ownedIdentities.has(checks.statIdentity(before))) {
        scrubLeaf(entry, before, checks);
      }
    }
  };

  visit();

  const remaining = scanAnchoredBackupTree(checks);

  for (const file of remaining.files.values()) {
    if (ownedIdentities.has(file.identity) || sensitiveHashes.has(file.sha256)) {
      throw new Error("sensitive task-owned payload remained after scrub");
    }
  }
};
