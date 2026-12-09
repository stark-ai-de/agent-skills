import fs from "node:fs";
import { hashBytes } from "./canonical-json.mjs";
import { normalizedGitFileMode } from "./git-index.mjs";

export const normalizedMode = function normalizedMode(stat, { gitRoot, gitRelative } = {}) {
  if (stat.isDirectory()) {
    return 0o755;
  }

  if (gitRoot && gitRelative) {
    return normalizedGitFileMode(gitRoot, gitRelative);
  }

  const permissions = stat.mode.toString(8).slice(-3);

  return /[1357]/u.test(permissions) ? 0o755 : 0o644;
};

export const manifestEntry = function manifestEntry({ path: relativePath, bytes, mode }) {
  return {
    path: relativePath,
    sha256: hashBytes(bytes),
    mode: mode.toString(8).padStart(4, "0"),
    byteLength: bytes.length,
  };
};

export const fileHash = function fileHash(filePath) {
  return hashBytes(fs.readFileSync(filePath));
};
