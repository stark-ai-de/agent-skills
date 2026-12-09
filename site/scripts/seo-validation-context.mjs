import path from "node:path";

export const distRoot = path.resolve(import.meta.dirname, "../dist");

export const assert = function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
};

export const normalizeRelativePath = function normalizeRelativePath(filePath) {
  return path.relative(distRoot, filePath).split(path.sep).join("/");
};
