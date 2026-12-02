import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import type { Target } from "./target-types.js";

const targetId = (target: Target): string =>
  createHash("sha256")
    .update(JSON.stringify([target.agent, target.configRoot, "user"]), "utf-8")
    .digest("hex");

const installationDirectory = (target: Target): string =>
  path.join(target.configRoot, "stark-ai", "bionic-reading", "installations");

const rootKey = (target: Target): string =>
  createHash("sha256").update(target.configRoot, "utf-8").digest("hex");

export const statePath = (target: Target): string =>
  path.join(installationDirectory(target), `${targetId(target)}.json`);

export const journalPath = (target: Target): string =>
  path.join(installationDirectory(target), `${targetId(target)}.pending.json`);

// Node exposes the numeric account on POSIX. Windows supplies a personal temp
// directory and profile, both protected by the account's inherited ACL.
export const runtimeRoot = (): string => {
  const account =
    process.getuid?.() ?? createHash("sha256").update(os.homedir().toLowerCase()).digest("hex");

  return path.join(os.tmpdir(), `stark-ai-bionic-reading-${account}`);
};

export const lockPath = (target: Target): string =>
  path.join(runtimeRoot(), `${rootKey(target)}.lock`);

export const recoveryPath = (target: Target, planId: string): string =>
  path.join(runtimeRoot(), `${rootKey(target)}.${planId}.json`);

export const legacyLockPath = (target: Target): string =>
  path.join(os.tmpdir(), "stark-ai-bionic-reading-locks", rootKey(target));

export const legacyRecoveryPath = (target: Target, planId: string): string =>
  path.join(os.tmpdir(), "stark-ai-bionic-reading-recovery", rootKey(target), `${planId}.json`);
