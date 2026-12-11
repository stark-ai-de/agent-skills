import fs from "node:fs";
import path from "node:path";

export const rel = function rel(root, file) {
  return path.relative(root, file).replaceAll("\\", "/") || ".";
};

export const readJson = function readJson(file) {
  if (!fs.existsSync(file)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
};
