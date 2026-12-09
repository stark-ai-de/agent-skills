import fs from "node:fs";
import path from "node:path";

import { readStableDescriptor, sameIdentity, statIdentity } from "./backup-write-verification.mjs";

const forceNoFollowFallback =
  process.env.NODE_ENV === "test" &&
  process.env.AGENT_MEMORY_CURATOR_TEST_FORCE_NO_NOFOLLOW === "1";

const noFollowFlag = forceNoFollowFallback ? undefined : fs.constants.O_NOFOLLOW;
const nonBlockFlag = fs.constants.O_NONBLOCK;
const directoryFlag = fs.constants.O_DIRECTORY;

export const capturePathSnapshot = function capturePathSnapshot(value, label) {
  const resolved = path.resolve(value);
  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  const snapshots = [];
  let current = filesystemRoot;

  for (const component of [null, ...components]) {
    if (component !== null) {
      current = path.join(current, component);
    }

    let stat;

    try {
      stat = fs.lstatSync(current, { bigint: true });
    } catch (error) {
      throw new Error(`${label} is not accessible: ${current}: ${error.message}`, { cause: error });
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`${label} contains symlink component: ${current}`);
    }

    snapshots.push({ identity: statIdentity(stat), path: current });
  }

  return snapshots;
};

export const assertPathSnapshot = function assertPathSnapshot(value, expected, label) {
  const current = capturePathSnapshot(value, label);

  if (
    current.length !== expected.length ||
    current.some(
      (entry, index) =>
        entry.path !== expected[index]?.path || entry.identity !== expected[index]?.identity,
    )
  ) {
    throw new Error(`${label} path identity changed during backup: ${path.resolve(value)}`);
  }
};

export const secureOpenFlags = function secureOpenFlags(
  base,
  label,
  { directory, nonBlocking } = {},
) {
  // Callers supply access and creation flags; these three flags occupy distinct bits.
  let flags = base;

  if (Number.isInteger(noFollowFlag)) {
    flags += noFollowFlag;
  }

  if (nonBlocking) {
    if (!Number.isInteger(nonBlockFlag)) {
      throw new TypeError(`${label} cannot be opened safely because O_NONBLOCK is unavailable`);
    }

    flags += nonBlockFlag;
  }

  if (directory && Number.isInteger(directoryFlag)) {
    flags += directoryFlag;
  }

  return flags;
};

export const openStableRegularFile = function openStableRegularFile(value, label) {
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
      before.length !== after.length ||
      before.some(
        (entry, index) =>
          entry.path !== after[index]?.path || entry.identity !== after[index]?.identity,
      )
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

export const readStablePath = function readStablePath(value, label) {
  const opened = openStableRegularFile(value, label);

  try {
    const content = readStableDescriptor(opened, label);
    assertPathSnapshot(opened.source, opened.pathSnapshot, label);

    return content;
  } finally {
    fs.closeSync(opened.descriptor);
  }
};
