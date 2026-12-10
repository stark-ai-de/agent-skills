import fs from "node:fs";
import path from "node:path";

const capturePathSnapshot = function capturePathSnapshot(value, label, statIdentity) {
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
      throw new Error(`${label} found symlink component: ${current}`);
    }

    snapshots.push({ identity: statIdentity(stat), path: current });
  }

  return snapshots;
};

const assertPathSnapshot = function assertPathSnapshot(value, expected, label, statIdentity) {
  const current = capturePathSnapshot(value, label, statIdentity);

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

export const createPathSnapshotChecks = function createPathSnapshotChecks(statIdentity) {
  return {
    capturePathSnapshot: (value, label) => capturePathSnapshot(value, label, statIdentity),
    assertPathSnapshot: (value, expected, label) =>
      assertPathSnapshot(value, expected, label, statIdentity),
  };
};
