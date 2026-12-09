import { createHash } from "node:crypto";
import { constants } from "node:fs";

import { sameArtifactSnapshot, sameInstalledArtifact } from "./render-artifact-identity.mjs";

const IO_BUFFER_BYTES = 64 * 1024;
const MAX_RENDER_ARTIFACT_BYTES = 256 * 1024 * 1024;

const descriptorDigest = function descriptorDigest(handle, size, operations) {
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_RENDER_ARTIFACT_BYTES) {
    throw new Error("installed render artifact size exceeds the fingerprint limit");
  }

  const digest = createHash("sha256");
  const buffer = Buffer.allocUnsafe(Math.min(IO_BUFFER_BYTES, size));
  let position = 0;

  while (position < size) {
    const requested = Math.min(buffer.length, size - position);
    const bytesRead = operations.readSync(handle, buffer, 0, requested, position);

    if (!Number.isInteger(bytesRead) || bytesRead <= 0 || bytesRead > requested) {
      throw new Error("installed render artifact changed while it was fingerprinted");
    }

    digest.update(buffer.subarray(0, bytesRead));
    position += bytesRead;
  }

  const probe = Buffer.allocUnsafe(1);

  if (operations.readSync(handle, probe, 0, 1, size) !== 0) {
    throw new Error("installed render artifact grew while it was fingerprinted");
  }

  return digest.digest("hex");
};

const openFingerprint = function openFingerprint(file, operations, description) {
  try {
    const noFollow = process.platform === "win32" ? 0 : constants.O_NOFOLLOW || 0;

    return operations.openSync(file, constants.O_RDONLY + noFollow);
  } catch (error) {
    throw new Error(`${description} could not be opened safely: ${file}`, { cause: error });
  }
};

export const fingerprintArtifact = function fingerprintArtifact(file, operations, description) {
  let pathBefore;

  try {
    pathBefore = operations.lstatSync(file);
  } catch (error) {
    throw new Error(`${description} could not be inspected: ${file}`, { cause: error });
  }

  if (pathBefore.isSymbolicLink?.() || !pathBefore.isFile?.()) {
    throw new Error(`${description} is not a regular non-symlink file: ${file}`);
  }

  const handle = openFingerprint(file, operations, description);

  try {
    const descriptorBefore = operations.fstatSync(handle);

    if (!descriptorBefore.isFile?.() || !sameArtifactSnapshot(pathBefore, descriptorBefore)) {
      throw new Error(`${description} changed while it was opened: ${file}`);
    }

    const digest = descriptorDigest(handle, descriptorBefore.size, operations);
    const descriptorAfter = operations.fstatSync(handle);
    let pathAfter;

    try {
      pathAfter = operations.lstatSync(file);
    } catch (error) {
      throw new Error(`${description} path disappeared: ${file}`, { cause: error });
    }

    if (
      !descriptorAfter.isFile?.() ||
      pathAfter.isSymbolicLink?.() ||
      !pathAfter.isFile?.() ||
      !sameArtifactSnapshot(descriptorBefore, descriptorAfter) ||
      !sameArtifactSnapshot(descriptorAfter, pathAfter)
    ) {
      throw new Error(`${description} changed while it was fingerprinted: ${file}`);
    }

    return {
      dev: descriptorAfter.dev,
      ino: descriptorAfter.ino,
      size: descriptorAfter.size,
      mtimeMs: descriptorAfter.mtimeMs,
      ctimeMs: descriptorAfter.ctimeMs,
      digest,
    };
  } finally {
    operations.closeSync(handle);
  }
};

export const verifyBackupArtifact = function verifyBackupArtifact(item, operations) {
  if (!item.backupIdentity) {
    throw new Error(`render backup has no content fingerprint: ${item.backup}`);
  }

  const current = fingerprintArtifact(item.backup, operations, "render backup");

  // rename(2) metadata semantics differ across platforms, so verify the
  // stable identity and content digest without comparing ctime.
  if (
    !sameInstalledArtifact(item.backupIdentity, current) ||
    item.backupIdentity.digest !== current.digest
  ) {
    throw new Error(`render backup changed after the destination was inspected: ${item.backup}`);
  }
};

export const verifyStagedArtifact = function verifyStagedArtifact(item, operations) {
  if (!item.expectedIdentity) {
    return;
  }

  let current;

  try {
    current = operations.lstatSync(item.staged);
  } catch (error) {
    throw new Error(`validated render artifact disappeared before commit: ${item.staged}`, {
      cause: error,
    });
  }

  if (
    current.isSymbolicLink?.() ||
    !current.isFile?.() ||
    !sameArtifactSnapshot(item.expectedIdentity, current)
  ) {
    throw new Error(`validated render artifact changed before commit: ${item.staged}`);
  }
};

export const verifyInstalledArtifact = function verifyInstalledArtifact(item, operations) {
  if (!item.expectedIdentity) {
    return;
  }

  if (!/^[0-9a-f]{64}$/u.test(item.expectedIdentity.digest || "")) {
    throw new Error(`validated render artifact has no content fingerprint: ${item.staged}`);
  }

  let pathBefore;

  try {
    pathBefore = operations.lstatSync(item.destination);
  } catch (error) {
    throw new Error(
      `installed render artifact identity could not be verified: ${item.destination}`,
      {
        cause: error,
      },
    );
  }

  if (
    pathBefore.isSymbolicLink?.() ||
    !pathBefore.isFile?.() ||
    !sameInstalledArtifact(item.expectedIdentity, pathBefore)
  ) {
    throw new Error(`installed render artifact has an unexpected identity: ${item.destination}`);
  }

  const handle = openFingerprint(item.destination, operations, "installed render artifact");

  try {
    const descriptorBefore = operations.fstatSync(handle);

    if (
      !descriptorBefore.isFile?.() ||
      !sameInstalledArtifact(item.expectedIdentity, descriptorBefore) ||
      !sameArtifactSnapshot(pathBefore, descriptorBefore)
    ) {
      throw new Error(`installed render artifact changed while it was opened: ${item.destination}`);
    }

    const digest = descriptorDigest(handle, item.expectedIdentity.size, operations);
    const descriptorAfter = operations.fstatSync(handle);
    let pathAfter;

    try {
      pathAfter = operations.lstatSync(item.destination);
    } catch (error) {
      throw new Error(`installed render artifact path disappeared: ${item.destination}`, {
        cause: error,
      });
    }

    if (
      !descriptorAfter.isFile?.() ||
      pathAfter.isSymbolicLink?.() ||
      !pathAfter.isFile?.() ||
      !sameArtifactSnapshot(descriptorBefore, descriptorAfter) ||
      !sameArtifactSnapshot(descriptorAfter, pathAfter) ||
      !sameInstalledArtifact(item.expectedIdentity, pathAfter)
    ) {
      throw new Error(
        `installed render artifact changed while it was fingerprinted: ${item.destination}`,
      );
    }

    if (digest !== item.expectedIdentity.digest) {
      throw new Error(
        `installed render artifact content fingerprint does not match validated bytes: ${item.destination}`,
      );
    }
  } finally {
    operations.closeSync(handle);
  }
};
