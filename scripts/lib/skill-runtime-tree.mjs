import fs from "node:fs";
import path from "node:path";

import { lstatIfPresent } from "./source-walk.mjs";

const directoryEntries = (directory) => {
  const stat = lstatIfPresent(directory);

  if (!stat) {
    return [];
  }

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`Runtime projection requires a regular directory: ${directory}`);
  }

  return fs.readdirSync(directory, { withFileTypes: true });
};

const assertRuntimePath = (root, directory) => {
  const relative = path.relative(root, directory);
  const segments = relative.split(path.sep).filter(Boolean);

  if (path.isAbsolute(relative) || segments[0] === "..") {
    throw new Error(`Runtime projection path leaves the repository: ${directory}`);
  }

  let current = path.resolve(root);

  for (const segment of ["", ...segments]) {
    current = path.join(current, segment);

    const stat = lstatIfPresent(current);

    if (!stat) {
      return;
    }

    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error(`Runtime projection requires a regular directory: ${current}`);
    }
  }
};

const readEntries = (directory, prefix, files) => {
  for (const entry of directoryEntries(directory)) {
    const file = path.join(directory, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      readEntries(file, relative, files);
    } else if (entry.isFile()) {
      files.set(relative, fs.readFileSync(file));
    } else {
      throw new Error(`Runtime projection does not permit links or special files: ${file}`);
    }
  }
};

export const runtimeTree = (directory, root) => {
  const files = new Map();

  assertRuntimePath(root, directory);
  readEntries(directory, "", files);

  return new Map(
    [...files].toSorted(([left], [right]) => Buffer.from(left).compare(Buffer.from(right))),
  );
};

const pruneEmptyDirectories = (directory) => {
  if (!lstatIfPresent(directory)) {
    return;
  }

  for (const entry of directoryEntries(directory)) {
    if (entry.isDirectory()) {
      pruneEmptyDirectories(path.join(directory, entry.name));
    }
  }

  if (fs.readdirSync(directory).length === 0) {
    fs.rmdirSync(directory);
  }
};

export const writeRuntimeTree = (directory, expected, actual) => {
  for (const relative of actual.keys()) {
    if (!expected.has(relative)) {
      fs.unlinkSync(path.join(directory, relative));
    }
  }

  pruneEmptyDirectories(directory);

  for (const [relative, bytes] of expected) {
    const file = path.join(directory, relative);

    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
};
