import fs from "node:fs";
import path from "node:path";

const recordFile = function recordFile(name, relativePath, tree, checks) {
  const { openStableRegularFile, readStableDescriptor, statIdentity, sha256 } = checks;
  let opened;

  try {
    opened = openStableRegularFile(path.resolve(name), "backup reconciliation");
    const content = readStableDescriptor(opened, "backup reconciliation");
    const after = fs.fstatSync(opened.descriptor, { bigint: true });

    tree.files.set(relativePath, {
      identity: statIdentity(after),
      sha256: sha256(content),
      size: content.length,
    });
  } finally {
    if (opened?.descriptor !== undefined) {
      fs.closeSync(opened.descriptor);
    }
  }
};

const recordDirectory = function recordDirectory(entry, before, parent, context) {
  const { relativePath, relativeDirectory, tree, checks, visit } = context;
  const { sameIdentity, statIdentity } = checks;
  const childPath = path.resolve(entry);

  process.chdir(entry);

  try {
    const current = fs.statSync(".", { bigint: true });
    const after = fs.lstatSync(childPath, { bigint: true });

    if (!sameIdentity(before, current) || !sameIdentity(after, current)) {
      throw new Error(`backup directory changed during reconciliation: ${relativePath}`);
    }

    tree.directories.set(relativePath, statIdentity(current));
    visit(relativePath);
  } finally {
    process.chdir("..");
  }

  if (!sameIdentity(parent, fs.statSync(".", { bigint: true }))) {
    throw new Error(`backup parent changed during reconciliation: ${relativeDirectory}`);
  }
};

export const scanAnchoredBackupTree = function scanAnchoredBackupTree(checks) {
  const tree = { directories: new Map(), files: new Map() };

  const visit = function visit(relativeDirectory) {
    const parent = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name));

    for (const { name } of entries) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${name}` : name;
      const before = fs.lstatSync(name, { bigint: true });

      if (before.isSymbolicLink()) {
        throw new Error(`backup reconciliation found symlink: ${relativePath}`);
      }

      if (before.isDirectory()) {
        recordDirectory(name, before, parent, {
          relativePath,
          relativeDirectory,
          tree,
          checks,
          visit,
        });
        continue;
      }

      if (!before.isFile()) {
        throw new Error(`backup reconciliation found unsupported entry: ${relativePath}`);
      }

      recordFile(name, relativePath, tree, checks);
    }
  };

  visit("");

  return tree;
};

const assertSamePaths = function assertSamePaths(expected, actual, label) {
  const expectedPaths = [...expected.keys()].toSorted();
  const actualPaths = [...actual.keys()].toSorted();

  if (expectedPaths.join("\n") !== actualPaths.join("\n")) {
    throw new Error(`backup ${label} set differs from recorded observations`);
  }
};

export const reconcileBackupTree = function reconcileBackupTree(
  directoryObservations,
  fileObservations,
  checks,
) {
  const tree = scanAnchoredBackupTree(checks);
  assertSamePaths(directoryObservations, tree.directories, "directory");
  assertSamePaths(fileObservations, tree.files, "file");

  for (const [relativePath, identity] of directoryObservations) {
    if (tree.directories.get(relativePath) !== identity) {
      throw new Error(`backup directory identity differs: ${relativePath}`);
    }
  }

  for (const [relativePath, expected] of fileObservations) {
    const actual = tree.files.get(relativePath);

    if (
      !actual ||
      actual.identity !== expected.identity ||
      actual.size !== expected.size ||
      actual.sha256 !== expected.sha256
    ) {
      throw new Error(`backup leaf differs from recorded observation: ${relativePath}`);
    }
  }
};
