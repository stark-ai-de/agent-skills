import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const pad = (value) => String(value).padStart(2, "0");

export const timestamp = (now = new Date()) =>
  [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");

const stateHome = (fail) => {
  const configured = process.env.XDG_STATE_HOME;

  if (!configured) {
    return path.join(os.homedir(), ".local", "state");
  }

  if (!path.isAbsolute(configured)) {
    fail("XDG_STATE_HOME must be an absolute path.", 1);
  }

  return path.resolve(configured);
};

export const identityHash = (value) =>
  crypto.createHash("sha256").update(path.resolve(value)).digest("hex").slice(0, 20);

export const defaultBackupRoot = (codexHome, fail) =>
  path.join(stateHome(fail), "agent-memory-curator-backups", "codex", identityHash(codexHome));

export const isWithin = function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === "" ||
    (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`))
  );
};

export const resolvePhysicalPathWithMissingTail = function resolvePhysicalPathWithMissingTail(
  value,
  label,
) {
  const resolved = path.resolve(value);
  const missingTail = [];
  let current = resolved;

  while (true) {
    try {
      const real = fs.realpathSync.native(current);

      return path.resolve(real, ...missingTail.toReversed());
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
        throw new Error(`${label} is not physically resolvable: ${current}: ${error.message}`, {
          cause: error,
        });
      }

      const parent = path.dirname(current);

      if (parent === current) {
        throw new Error(`${label} has no resolvable filesystem ancestor: ${resolved}`, {
          cause: error,
        });
      }

      missingTail.push(path.basename(current));
      current = parent;
    }
  }
};
