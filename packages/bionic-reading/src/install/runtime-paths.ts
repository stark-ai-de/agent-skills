import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import type { Target } from "./target-types.js";

export const rootKey = (target: Target): string =>
  createHash("sha256").update(target.configRoot, "utf-8").digest("hex");

// Node exposes the numeric account on POSIX. Windows supplies a personal temp
// directory and profile, both protected by the account's inherited ACL.
export const runtimeRoot = (): string => {
  const account =
    process.getuid?.() ?? createHash("sha256").update(os.homedir().toLowerCase()).digest("hex");

  return path.join(os.tmpdir(), `stark-ai-bionic-reading-${account}`);
};

export const legacyLockPath = (target: Target): string =>
  path.join(os.tmpdir(), "stark-ai-bionic-reading-locks", rootKey(target));

export const legacyRecoveryPath = (target: Target, planId: string): string =>
  path.join(os.tmpdir(), "stark-ai-bionic-reading-recovery", rootKey(target), `${planId}.json`);
