import fs from "node:fs";
import path from "node:path";
import { assertInside, assertSafeNode, fromPosix, toPosix } from "./projection-paths.mjs";

const POSIX_SEPARATOR = "/";
const GENERATED_CACHE_SEGMENTS = new Set(["__pycache__"]);
const GENERATED_CACHE_SUFFIX = /\.(?:py[cod]|pyd)$/u;

export const comparePosixPaths = function comparePosixPaths(left, right) {
  return Buffer.from(left).compare(Buffer.from(right));
};

export const isGeneratedCachePath = function isGeneratedCachePath(relative) {
  const segments = relative.split(POSIX_SEPARATOR);

  return (
    segments.some((segment) => GENERATED_CACHE_SEGMENTS.has(segment)) ||
    GENERATED_CACHE_SUFFIX.test(segments.at(-1) ?? "")
  );
};

export const treeEntries = function treeEntries(absolute, relative, excludeGeneratedCaches) {
  return fs
    .readdirSync(absolute, { withFileTypes: true })
    .map((entry) => toPosix(path.join(relative, entry.name)))
    .filter((entry) => !excludeGeneratedCaches || !isGeneratedCachePath(entry))
    .toSorted(comparePosixPaths);
};

export const enumerateTree = function enumerateTree(
  root,
  relative = "",
  { excludeGeneratedCaches = false } = {},
) {
  const absolute = relative ? path.join(root, fromPosix(relative)) : root;
  assertInside(root, absolute);
  const stat = assertSafeNode(absolute, relative || ".");

  if (stat.isFile()) {
    return [{ relative, absolute, stat }];
  }

  const entries = treeEntries(absolute, relative, excludeGeneratedCaches);

  return entries.flatMap((entry) => enumerateTree(root, entry, { excludeGeneratedCaches }));
};

export const listProjectionFiles = function listProjectionFiles(root) {
  return enumerateTree(root).map((entry) => entry.relative);
};
