import fs from "node:fs";

const writeBackupContent = function writeBackupContent(descriptor, { name, content, label }) {
  let written = 0;

  while (written < content.length) {
    const count = fs.writeSync(descriptor, content, written, content.length - written, written);

    if (count === 0) {
      throw new Error(`${label} destination made no write progress: ${name}`);
    }

    written += count;
  }

  fs.fsyncSync(descriptor);
};

export const writeAndVerifyBackup = function writeAndVerifyBackup(
  { descriptor, destination, before, parentBefore },
  { name, content, expectedHash, label },
  { readStableDescriptor, sameIdentity, sha256 },
) {
  writeBackupContent(descriptor, { name, content, label });

  const afterWrite = fs.fstatSync(descriptor, { bigint: true });
  const pathAfter = fs.lstatSync(name, { bigint: true });
  const parentAfter = fs.statSync(".", { bigint: true });

  if (
    !sameIdentity(before, afterWrite) ||
    !sameIdentity(afterWrite, pathAfter) ||
    !sameIdentity(parentBefore, parentAfter) ||
    afterWrite.size !== BigInt(content.length)
  ) {
    throw new Error(`${label} destination identity changed while writing: ${name}`);
  }

  const copied = readStableDescriptor({ descriptor, source: destination }, `${label} destination`);

  if (sha256(copied) !== expectedHash) {
    throw new Error(`${label} content failed verification: ${name}`);
  }
};
