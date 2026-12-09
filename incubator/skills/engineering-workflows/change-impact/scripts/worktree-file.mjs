import { requireValue } from "./input-contract.mjs";
import path from "node:path";
import fs from "node:fs";

export const readBoundedFile = (fd, maxFileBytes) => {
  // A writer can grow the file after either stat. Allocate and read only the
  // fixed budget plus one detection byte, never readFileSync's growing buffer.

  const data = Buffer.alloc(maxFileBytes + 1);
  let length = 0;

  while (length < data.length) {
    const count = fs.readSync(fd, data, length, data.length - length, null);

    if (count === 0) {
      break;
    }

    length += count;
  }

  if (length > maxFileBytes) {
    throw new Error("large-file");
  }

  return data.subarray(0, length);
};

export const worktreePathExists = (root, file) => {
  let cursor = root;

  for (const part of file.split("/")) {
    cursor = path.join(cursor, part);
    let stat;

    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error.code === "ENOENT") {
        return false;
      }

      throw error;
    }

    if (stat.isSymbolicLink()) {
      throw new Error("symlink");
    }
  }

  return true;
};

export const excluded = function excluded(file) {
  const parts = file.split("/");

  if (
    parts.some((p) =>
      [
        ".git",
        ".worktrees",
        "node_modules",
        "vendor",
        "dist",
        "build",
        ".next",
        "coverage",
        ".cache",
        ".venv",
      ].includes(p),
    )
  ) {
    return "dependency-or-build";
  }

  return parts.some((p) =>
    /^\.env(?:\.|$)|^(?:secrets?|credentials?)(?:\.|$)|^(?:id_rsa|id_ed25519|\.netrc|\.npmrc|auth\.json)$|\.(?:pem|key|p12|pfx)$/iu.test(
      p,
    ),
  )
    ? "secret-path"
    : null;
};

export const inScope = function inScope(file, scopes) {
  return scopes.some((scope) => scope === "." || file === scope || file.startsWith(`${scope}/`));
};

export const readWorktreeFile = (root, file, maxFileBytes) => {
  const full = path.join(root, file);

  if (!worktreePathExists(root, file)) {
    return null;
  }

  const stat = fs.lstatSync(full);

  if (!stat.isFile()) {
    throw new Error("non-regular-file");
  }

  if (stat.size > maxFileBytes) {
    throw new Error("large-file");
  }

  const real = fs.realpathSync(full);

  if (!real.startsWith(root + path.sep)) {
    throw new Error("external-path");
  }

  const { O_NOFOLLOW = 0, O_NONBLOCK = 0 } = fs.constants;
  const fd = fs.openSync(full, O_NOFOLLOW + O_NONBLOCK);

  try {
    const opened = fs.fstatSync(fd);
    requireValue(
      [opened.isFile(), opened.dev === stat.dev, opened.ino === stat.ino].every(Boolean),
      "File changed during collection",
    );

    if (opened.size > maxFileBytes) {
      throw new Error("large-file");
    }

    return readBoundedFile(fd, maxFileBytes);
  } finally {
    fs.closeSync(fd);
  }
};
