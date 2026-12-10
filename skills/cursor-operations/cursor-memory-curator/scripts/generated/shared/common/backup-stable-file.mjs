import fs from "node:fs";
import path from "node:path";

const samePathSnapshot = function samePathSnapshot(before, after) {
  return (
    before.length === after.length &&
    before.every(
      (entry, index) =>
        entry.path === after[index].path && entry.identity === after[index].identity,
    )
  );
};

const openStableRegularFile = function openStableRegularFile(
  value,
  label,
  { capturePathSnapshot, secureOpenFlags, sameIdentity },
) {
  const resolved = path.resolve(value);
  const before = capturePathSnapshot(resolved, label);
  let descriptor;

  try {
    descriptor = fs.openSync(
      resolved,
      secureOpenFlags(fs.constants.O_RDONLY, label, { nonBlocking: true }),
    );
    const descriptorStat = fs.fstatSync(descriptor, { bigint: true });
    const after = capturePathSnapshot(resolved, label);
    const leafStat = fs.lstatSync(resolved, { bigint: true });

    if (
      !descriptorStat.isFile() ||
      !sameIdentity(descriptorStat, leafStat) ||
      !samePathSnapshot(before, after)
    ) {
      throw new Error(`${label} changed while it was opened: ${resolved}`);
    }

    return { descriptor, descriptorStat, pathSnapshot: after, source: resolved };
  } catch (error) {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }

    throw error;
  }
};

const readStableDescriptor = function readStableDescriptor(opened, label, statVersion) {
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

const readStablePath = function readStablePath(value, label, { open, read, assertPathSnapshot }) {
  const opened = open(value, label);

  try {
    const content = read(opened, label);
    assertPathSnapshot(opened.source, opened.pathSnapshot, label);

    return content;
  } finally {
    fs.closeSync(opened.descriptor);
  }
};

export const createStableFileReaders = function createStableFileReaders(checks) {
  const open = (value, label) => openStableRegularFile(value, label, checks);
  const read = (opened, label) => readStableDescriptor(opened, label, checks.statVersion);

  return {
    openStableRegularFile: open,
    readStableDescriptor: read,
    readStablePath: (value, label) =>
      readStablePath(value, label, { open, read, assertPathSnapshot: checks.assertPathSnapshot }),
  };
};
