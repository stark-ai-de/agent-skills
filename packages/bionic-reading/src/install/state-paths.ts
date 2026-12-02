import { createHash } from "node:crypto";
import { rootKey, runtimeRoot } from "./runtime-paths.js";
import path from "node:path";
import type { Target } from "./target-types.js";

const targetId = (target: Target): string =>
  createHash("sha256")
    .update(JSON.stringify([target.agent, target.configRoot, "user"]), "utf-8")
    .digest("hex");

const installationDirectory = (target: Target): string =>
  path.join(target.configRoot, "stark-ai", "bionic-reading", "installations");

export const statePath = (target: Target): string =>
  path.join(installationDirectory(target), `${targetId(target)}.json`);

export const journalPath = (target: Target): string =>
  path.join(installationDirectory(target), `${targetId(target)}.pending.json`);

export const lockPath = (target: Target): string =>
  path.join(runtimeRoot(), `${rootKey(target)}.lock`);

export const recoveryPath = (target: Target, planId: string): string =>
  path.join(runtimeRoot(), `${rootKey(target)}.${planId}.json`);
