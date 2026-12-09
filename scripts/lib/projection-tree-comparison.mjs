import fs from "node:fs";
import path from "node:path";
import { hashBytes } from "./canonical-json.mjs";
import { normalizedMode } from "./projection-file-metadata.mjs";
import { assertInside, assertSafeNode, fromPosix } from "./projection-paths.mjs";
import { comparePosixPaths, enumerateTree, treeEntries } from "./projection-tree.mjs";

const directoryChildren = function directoryChildren(root, absolute, relative, options) {
  const entries = treeEntries(absolute, relative, options.excludeGeneratedCaches);
  const result = [];

  for (const entry of entries) {
    const child = path.join(root, fromPosix(entry));
    const childStat = assertSafeNode(child, entry);

    if (childStat.isDirectory()) {
      result.push(entry);
    }
  }

  return result;
};

export const directoryModes = function directoryModes(root, relative = "", options = {}) {
  const absolute = relative ? path.join(root, fromPosix(relative)) : root;
  assertInside(root, absolute);
  const stat = assertSafeNode(absolute, relative || ".");

  if (!stat.isDirectory()) {
    return [];
  }

  return [
    { relative: relative || ".", mode: stat.mode % 0o1000 },
    ...directoryChildren(root, absolute, relative, options).flatMap((entry) =>
      directoryModes(root, entry, options),
    ),
  ];
};

const fileIndex = function fileIndex(root, options) {
  return new Map(
    enumerateTree(root, "", options).map((entry) => [
      entry.relative,
      { hash: hashBytes(fs.readFileSync(entry.absolute)), mode: normalizedMode(entry.stat) },
    ]),
  );
};

const orderedPaths = function orderedPaths(left, right) {
  return [...new Set([...left.keys(), ...right.keys()])].toSorted(comparePosixPaths);
};

const compareFiles = function compareFiles(left, right) {
  const drift = [];

  for (const relative of orderedPaths(left, right)) {
    const expected = left.get(relative);
    const actual = right.get(relative);

    if (!expected) {
      drift.push(`unexpected ${relative}`);
    } else if (!actual) {
      drift.push(`missing ${relative}`);
    } else if (expected.hash !== actual.hash) {
      drift.push(`changed ${relative}`);
    } else if (expected.mode !== actual.mode) {
      drift.push(`mode ${relative}`);
    }
  }

  return drift;
};

const compareDirectories = function compareDirectories(left, right) {
  const drift = [];

  for (const relative of orderedPaths(left, right)) {
    if (!left.has(relative)) {
      drift.push(`unexpected directory ${relative}`);
    } else if (!right.has(relative)) {
      drift.push(`missing directory ${relative}`);
    }
  }

  return drift;
};

export const compareTrees = function compareTrees(leftRoot, rightRoot, options = {}) {
  const fileDrift = compareFiles(fileIndex(leftRoot, options), fileIndex(rightRoot, options));

  const leftDirectories = new Set(
    directoryModes(leftRoot, "", options).map(({ relative }) => relative),
  );

  const rightDirectories = new Set(
    directoryModes(rightRoot, "", options).map(({ relative }) => relative),
  );

  return [...fileDrift, ...compareDirectories(leftDirectories, rightDirectories)];
};
