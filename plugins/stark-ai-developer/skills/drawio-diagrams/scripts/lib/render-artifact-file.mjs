import { sameArtifactSnapshot, readDescriptorDigest } from "./artifact-digest.mjs";
import fs from "node:fs";

export const MAX_RENDER_ARTIFACT_BYTES = 256 * 1024 * 1024;

export const invalidArtifact = function invalidArtifact(format, reason) {
  throw new Error(`draw.io export created an invalid ${format} artifact: ${reason}`);
};

const artifactStat = function artifactStat(file, format) {
  let stat;

  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`draw.io export did not create a ${format} artifact`, { cause: error });
    }

    throw error;
  }

  if (stat.isSymbolicLink()) {
    invalidArtifact(format, "output is a symbolic link");
  }

  if (!stat.isFile() || stat.size === 0) {
    throw new Error(`draw.io export created an empty or non-file ${format} artifact`);
  }

  return stat;
};

const openArtifactDescriptor = function openArtifactDescriptor(file, format) {
  try {
    const noFollow = process.platform === "win32" ? 0 : (fs.constants.O_NOFOLLOW ?? 0);

    // O_RDONLY selects the access mode and O_NOFOLLOW is a separate flag.
    return fs.openSync(file, fs.constants.O_RDONLY + noFollow);
  } catch (error) {
    if (error?.code === "ELOOP") {
      invalidArtifact(format, "output is a symbolic link");
    }

    if (error?.code === "ENOENT") {
      invalidArtifact(format, "output changed before validation");
    }

    throw error;
  }
};

export const openArtifact = function openArtifact(file, format) {
  const pathStat = artifactStat(file, format);
  const handle = openArtifactDescriptor(file, format);

  let descriptorStat;

  try {
    descriptorStat = fs.fstatSync(handle);
  } catch (error) {
    fs.closeSync(handle);
    throw error;
  }

  if (!descriptorStat.isFile() || !sameArtifactSnapshot(pathStat, descriptorStat)) {
    fs.closeSync(handle);
    invalidArtifact(format, "output changed before validation");
  }

  return { handle, stat: descriptorStat };
};

export const validatedArtifactIdentity = function validatedArtifactIdentity(
  file,
  format,
  { handle, stat: expected },
  digest,
) {
  const descriptorStat = fs.fstatSync(handle);
  let pathStat;

  try {
    pathStat = artifactStat(file, format);
  } catch (error) {
    invalidArtifact(format, `output changed during validation (${error.message})`);
  }

  if (
    !sameArtifactSnapshot(expected, descriptorStat) ||
    !sameArtifactSnapshot(descriptorStat, pathStat)
  ) {
    invalidArtifact(format, "output changed during validation");
  }

  return {
    dev: pathStat.dev,
    ino: pathStat.ino,
    size: pathStat.size,
    mtimeMs: pathStat.mtimeMs,
    ctimeMs: pathStat.ctimeMs,
    digest,
  };
};

export const descriptorDigest = function descriptorDigest(handle, size, format) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_RENDER_ARTIFACT_BYTES) {
    invalidArtifact(format, "file exceeds fingerprint size limit");
  }

  return readDescriptorDigest(handle, size, {
    operations: fs,
    integerReads: false,
    fail: (change) => invalidArtifact(format, `file ${change} while its content was fingerprinted`),
  });
};
