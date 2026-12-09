import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const filesBelow = (directory) => {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const files = [];

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...filesBelow(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }

  return files;
};

export const sha256 = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const describeLeaf = (entry, full, relative) => {
  if (entry.isFile()) {
    const stat = fs.statSync(full);

    return `file:${relative}:${stat.size}:${sha256(full)}`;
  }

  if (entry.isSymbolicLink()) {
    return `symlink:${relative}:${fs.readlinkSync(full)}`;
  }

  return `other:${relative}`;
};

const visit = (root, current, entries) => {
  const sorted = fs
    .readdirSync(current, { withFileTypes: true })
    .toSorted((left, right) => left.name.localeCompare(right.name));

  for (const entry of sorted) {
    const full = path.join(current, entry.name);
    const relative = path.relative(root, full).split(path.sep).join("/");

    if (entry.isDirectory()) {
      entries.push(`directory:${relative}`);
      visit(root, full, entries);
    } else {
      entries.push(describeLeaf(entry, full, relative));
    }
  }
};

export const snapshotTree = (directory) => {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const entries = [];

  visit(directory, directory, entries);

  return entries;
};

export const treeContainsHash = (directory, expectedHash) =>
  filesBelow(directory).some((file) => {
    try {
      return fs.lstatSync(file).isFile() && sha256(file) === expectedHash;
    } catch {
      return false;
    }
  });
