import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";

const pad = function pad(value) {
  return String(value).padStart(2, "0");
};

export const timestamp = function timestamp() {
  const now = new Date();

  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
};

const stateHome = function stateHome() {
  const configured = process.env.XDG_STATE_HOME;

  if (!configured) {
    return path.join(os.homedir(), ".local", "state");
  }

  if (!path.isAbsolute(configured)) {
    fail("XDG_STATE_HOME must be an absolute path.", 1);
  }

  return path.resolve(configured);
};

export const identityHash = function identityHash(value) {
  return crypto.createHash("sha256").update(path.resolve(value)).digest("hex").slice(0, 20);
};

export const defaultBackupRoot = function defaultBackupRoot(runtime, identity) {
  return path.join(stateHome(), "agent-memory-curator-backups", runtime, identityHash(identity));
};
