import { sameArtifactSnapshot } from "./artifact-digest.mjs";
import { descriptorDigest } from "./render-descriptor-digest.mjs";
import { constants } from "node:fs";

import { isRegularArtifact, sameInstalledArtifact } from "./render-artifact-identity.mjs";

const openFingerprint = function openFingerprint(file, operations, description) {
  try {
    const noFollow = process.platform === "win32" ? 0 : constants.O_NOFOLLOW || 0;

    return operations.openSync(file, constants.O_RDONLY + noFollow);
  } catch (error) {
    throw new Error(`${description} could not be opened safely: ${file}`, { cause: error });
  }
};

const inspectArtifact = (file, operations, failure) => {
  try {
    return operations.lstatSync(file);
  } catch (error) {
    throw new Error(`${failure}: ${file}`, { cause: error });
  }
};

const verifyReadSnapshot = (
  file,
  operations,
  { descriptorBefore, descriptorAfter },
  description,
) => {
  const pathAfter = inspectArtifact(file, operations, `${description} path disappeared`);

  if (
    !descriptorAfter.isFile?.() ||
    !isRegularArtifact(pathAfter) ||
    !sameArtifactSnapshot(descriptorBefore, descriptorAfter) ||
    !sameArtifactSnapshot(descriptorAfter, pathAfter)
  ) {
    throw new Error(`${description} changed while it was fingerprinted: ${file}`);
  }
};

export const fingerprintArtifact = function fingerprintArtifact(file, operations, description) {
  const pathBefore = inspectArtifact(file, operations, `${description} could not be inspected`);

  if (!isRegularArtifact(pathBefore)) {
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
    verifyReadSnapshot(file, operations, { descriptorBefore, descriptorAfter }, description);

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

  if (!isRegularArtifact(current) || !sameArtifactSnapshot(item.expectedIdentity, current)) {
    throw new Error(`validated render artifact changed before commit: ${item.staged}`);
  }
};

const inspectInstalledArtifact = (item, operations) => {
  if (!/^[0-9a-f]{64}$/u.test(item.expectedIdentity.digest || "")) {
    throw new Error(`validated render artifact has no content fingerprint: ${item.staged}`);
  }

  const pathBefore = inspectArtifact(
    item.destination,
    operations,
    "installed render artifact identity could not be verified",
  );

  if (!isRegularArtifact(pathBefore) || !sameInstalledArtifact(item.expectedIdentity, pathBefore)) {
    throw new Error(`installed render artifact has an unexpected identity: ${item.destination}`);
  }

  return pathBefore;
};

export const verifyInstalledArtifact = function verifyInstalledArtifact(item, operations) {
  if (!item.expectedIdentity) {
    return;
  }

  const pathBefore = inspectInstalledArtifact(item, operations);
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
    verifyReadSnapshot(
      item.destination,
      operations,
      { descriptorBefore, descriptorAfter },
      "installed render artifact",
    );

    if (digest !== item.expectedIdentity.digest) {
      throw new Error(
        `installed render artifact content fingerprint does not match validated bytes: ${item.destination}`,
      );
    }
  } finally {
    operations.closeSync(handle);
  }
};
