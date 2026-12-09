import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const MAX_TRANSACTIONAL_OUTPUT_BYTES = 128 * 1024 * 1024;

const regularFileStats = function regularFileStats(stats) {
  if (stats.isSymbolicLink?.() || !stats.isFile()) {
    throw new Error("transactional outputs and backups must remain regular files");
  }

  return stats;
};

const statIdentity = function statIdentity(stats) {
  return { dev: stats.dev, ino: stats.ino };
};

const sameIdentity = function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
};

const digest = function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
};

const sameFileState = function sameFileState(left, right) {
  return (
    sameIdentity(statIdentity(left), statIdentity(right)) &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs &&
    left.ctimeMs === right.ctimeMs
  );
};

const readDescriptorBounded = function readDescriptorBounded(descriptor) {
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const remaining = MAX_TRANSACTIONAL_OUTPUT_BYTES + 1 - totalBytes;
    const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, remaining));
    const bytesRead = readSync(descriptor, chunk, 0, chunk.length, null);

    if (bytesRead === 0) {
      return Buffer.concat(chunks, totalBytes);
    }

    totalBytes += bytesRead;

    if (totalBytes > MAX_TRANSACTIONAL_OUTPUT_BYTES) {
      throw new Error("transactional output exceeds the content-snapshot byte limit");
    }

    chunks.push(chunk.subarray(0, bytesRead));
  }
};

export const nativeRegularFileSnapshot = function nativeRegularFileSnapshot(file) {
  const pathStats = regularFileStats(lstatSync(file));

  const flags = process.platform === "win32" ? 0 : (constants.O_NOFOLLOW ?? 0);

  let descriptor;

  try {
    descriptor = openSync(file, flags);
    const before = regularFileStats(fstatSync(descriptor));

    if (!sameFileState(pathStats, before)) {
      throw new Error("regular file changed while it was being opened");
    }

    const bytes = readDescriptorBounded(descriptor);
    const after = regularFileStats(fstatSync(descriptor));
    const finalPathStats = regularFileStats(lstatSync(file));
    const beforeIdentity = statIdentity(before);

    if (
      !sameFileState(before, after) ||
      !sameFileState(after, finalPathStats) ||
      bytes.length !== after.size
    ) {
      throw new Error("regular file changed while its content was being read");
    }

    return {
      ...beforeIdentity,
      size: after.size,
      mtimeMs: after.mtimeMs,
      ctimeMs: after.ctimeMs,
      digest: digest(bytes),
    };
  } finally {
    if (descriptor !== undefined) {
      closeSync(descriptor);
    }
  }
};

export const regularFileSnapshot = function regularFileSnapshot(operations, file) {
  if (typeof operations.snapshotRegularFileSync === "function") {
    return operations.snapshotRegularFileSync(file);
  }

  const before = regularFileStats(operations.lstatSync(file));
  const bytes = operations.readFileSync(file);
  const after = regularFileStats(operations.lstatSync(file));
  const beforeIdentity = statIdentity(before);

  if (
    !sameIdentity(beforeIdentity, statIdentity(after)) ||
    (typeof after.size === "number" && bytes.length !== after.size)
  ) {
    throw new Error("regular file changed while its content was being read");
  }

  return {
    ...beforeIdentity,
    size: bytes.length,
    digest: digest(bytes),
  };
};

export const sameSnapshot = function sameSnapshot(left, right) {
  return sameIdentity(left, right) && left.size === right.size && left.digest === right.digest;
};
