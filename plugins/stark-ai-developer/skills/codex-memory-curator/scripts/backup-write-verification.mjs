import fs from "node:fs";
import path from "node:path";

export const statIdentity = function statIdentity(stat) {
  // POSIX mode encodes the file type above the lowest four octal digits.
  const mode = stat.mode % 65_536n;
  const fileType = mode - (mode % 4096n);

  return `${stat.dev}:${stat.ino}:${fileType}`;
};

export const statVersion = function statVersion(stat) {
  return `${statIdentity(stat)}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
};

export const sameIdentity = function sameIdentity(left, right) {
  return statIdentity(left) === statIdentity(right);
};

export const readStableDescriptor = function readStableDescriptor(opened, label) {
  const before = fs.fstatSync(opened.descriptor, { bigint: true });
  const chunks = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let position = 0;

  while (true) {
    const bytesRead = fs.readSync(opened.descriptor, buffer, 0, buffer.length, position);

    if (bytesRead === 0) {
      break;
    }

    chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    position += bytesRead;
  }

  const after = fs.fstatSync(opened.descriptor, { bigint: true });

  if (statVersion(before) !== statVersion(after)) {
    throw new Error(`${label} changed while it was read: ${opened.source}`);
  }

  return Buffer.concat(chunks);
};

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

const writeAndVerifyBackup = function writeAndVerifyBackup(
  { descriptor, destination, before, parentBefore },
  { name, content, expectedHash, label },
  { sha256 },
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

const assertBackupFileSegment = (name, label) => {
  if (!name || [".", ".."].includes(name) || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe file segment: ${name}`);
  }
};

export const createExclusiveWriter = ({ secureOpenFlags, sha256, testCheckpoint }) =>
  function writeExclusiveFile(
    name,
    { content, expectedHash, label, relativePath },
    taskOwnedFiles,
  ) {
    assertBackupFileSegment(name, label);

    const parentBefore = fs.statSync(".", { bigint: true });
    const destination = path.resolve(name);
    let descriptor;

    try {
      descriptor = fs.openSync(
        name,
        secureOpenFlags(fs.constants.O_RDWR + fs.constants.O_CREAT + fs.constants.O_EXCL, label),
        0o600,
      );
      const before = fs.fstatSync(descriptor, { bigint: true });
      const pathBefore = fs.lstatSync(name, { bigint: true });

      if (!before.isFile() || !sameIdentity(before, pathBefore) || before.size !== 0n) {
        throw new Error(`${label} destination identity was not exclusively created: ${name}`);
      }

      const observation = {
        identity: statIdentity(before),
        path: relativePath,
        sha256: sha256(Buffer.alloc(0)),
        size: 0,
      };

      taskOwnedFiles.set(relativePath, observation);
      testCheckpoint(label === "backup payload" ? "before-destination-write" : "");
      writeAndVerifyBackup(
        { descriptor, destination, before, parentBefore },
        { name, content, expectedHash, label },
        { sha256 },
      );
      observation.sha256 = expectedHash;
      observation.size = content.length;

      return observation;
    } finally {
      if (descriptor !== undefined) {
        fs.closeSync(descriptor);
      }
    }
  };
