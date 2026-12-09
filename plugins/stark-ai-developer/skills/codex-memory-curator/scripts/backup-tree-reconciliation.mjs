import fs from "node:fs";
import path from "node:path";
import { sameIdentity, statIdentity, readStableDescriptor } from "./backup-write-verification.mjs";
import { sha256 } from "./backup-plan.mjs";
import { openStableRegularFile } from "./backup-path-security.mjs";

const visitDirectory = (
  name,
  { before, parentStat, relativeDirectory, relativePath },
  directories,
  visit,
) => {
  const childPath = path.resolve(name);
  process.chdir(name);

  try {
    const current = fs.statSync(".", { bigint: true });
    const after = fs.lstatSync(childPath, { bigint: true });

    if (!sameIdentity(before, current) || !sameIdentity(after, current)) {
      throw new Error(`backup directory changed during reconciliation: ${relativePath}`);
    }

    directories.set(relativePath, statIdentity(current));
    visit(relativePath);
  } finally {
    process.chdir("..");
  }

  if (!sameIdentity(parentStat, fs.statSync(".", { bigint: true }))) {
    throw new Error(`backup parent changed during reconciliation: ${relativeDirectory}`);
  }
};

const recordFile = (name, relativePath, files) => {
  let opened;

  try {
    opened = openStableRegularFile(path.resolve(name), "backup reconciliation");
    const content = readStableDescriptor(opened, "backup reconciliation");
    const after = fs.fstatSync(opened.descriptor, { bigint: true });
    files.set(relativePath, {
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

export const scanAnchoredBackupTree = function scanAnchoredBackupTree() {
  const tree = { directories: new Map(), files: new Map() };

  const visit = function visit(relativeDirectory) {
    const parentStat = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
      const before = fs.lstatSync(entry.name, { bigint: true });

      if (before.isSymbolicLink()) {
        throw new Error(`backup reconciliation found symlink: ${relativePath}`);
      }

      if (before.isDirectory()) {
        visitDirectory(
          entry.name,
          { before, parentStat, relativeDirectory, relativePath },
          tree.directories,
          visit,
        );

        continue;
      }

      if (!before.isFile()) {
        throw new Error(`backup reconciliation found unsupported entry: ${relativePath}`);
      }

      recordFile(entry.name, relativePath, tree.files);
    }
  };

  visit("");

  return tree;
};

export const reconcileBackupTree = function reconcileBackupTree(
  directoryObservations,
  fileObservations,
) {
  const tree = scanAnchoredBackupTree();
  const expectedDirectories = [...directoryObservations.keys()].toSorted();
  const actualDirectories = [...tree.directories.keys()].toSorted();
  const expectedFiles = [...fileObservations.keys()].toSorted();
  const actualFiles = [...tree.files.keys()].toSorted();

  if (expectedDirectories.join("\n") !== actualDirectories.join("\n")) {
    throw new Error("backup directory set differs from recorded observations");
  }

  if (expectedFiles.join("\n") !== actualFiles.join("\n")) {
    throw new Error("backup file set differs from recorded observations");
  }

  for (const [relativePath, identity] of directoryObservations) {
    if (tree.directories.get(relativePath) !== identity) {
      throw new Error(`backup directory identity differs: ${relativePath}`);
    }
  }

  for (const [relativePath, expected] of fileObservations) {
    const actual = tree.files.get(relativePath);

    if (
      !actual ||
      ["identity", "size", "sha256"].some((field) => actual[field] !== expected[field])
    ) {
      throw new Error(`backup leaf differs from recorded observation: ${relativePath}`);
    }
  }
};
