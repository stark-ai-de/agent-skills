import crypto from "node:crypto";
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

export const defaultBackupRoot = (repo, fail) =>
  path.join(stateHome(fail), "agent-memory-curator-backups", "cursor", identityHash(repo));
