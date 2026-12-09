import fs from "node:fs";
import { sameIdentity } from "./backup-write-verification.mjs";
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

export const scrubOwnedLeaf = (name, before) => {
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
