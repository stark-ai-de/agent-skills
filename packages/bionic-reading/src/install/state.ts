import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { InstallationState, Target } from "./types.js";

export const RUNTIME_VERSION = "0.0.0";

export class UnsupportedStateSchemaError extends Error {
  constructor(readonly schema: unknown) {
    super(`Unsupported Bionic Reading state schema: ${String(schema)}`);
  }
}

export class CorruptStateError extends Error {}

export async function canonicalRoot(root: string): Promise<string> {
  const absolute = path.resolve(root);
  let existing = absolute;
  const missing: string[] = [];
  while (true) {
    try {
      const resolved = await realpath(existing);
      return path.join(resolved, ...missing.reverse());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const parent = path.dirname(existing);
      if (parent === existing) throw error;
      missing.push(path.basename(existing));
      existing = parent;
    }
  }
}

export function targetId(target: Target): string {
  return createHash("sha256")
    .update(JSON.stringify([target.agent, target.configRoot, "user"]), "utf8")
    .digest("hex");
}

export function statePath(target: Target): string {
  return path.join(
    target.configRoot,
    "stark-ai",
    "bionic-reading",
    "installations",
    `${targetId(target)}.json`,
  );
}

export function journalPath(target: Target): string {
  return path.join(
    target.configRoot,
    "stark-ai",
    "bionic-reading",
    "installations",
    `${targetId(target)}.pending.json`,
  );
}

export function lockPath(target: Target): string {
  const key = createHash("sha256").update(target.configRoot, "utf8").digest("hex");
  return path.join(os.tmpdir(), "stark-ai-bionic-reading-locks", key);
}

export function recoveryPath(target: Target, planId: string): string {
  const key = createHash("sha256").update(target.configRoot, "utf8").digest("hex");
  return path.join(os.tmpdir(), "stark-ai-bionic-reading-recovery", key, `${planId}.json`);
}

export async function readState(target: Target): Promise<InstallationState | null> {
  let source: string;
  try {
    source = await readFile(statePath(target), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new CorruptStateError("Bionic Reading ownership state is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object")
    throw new CorruptStateError("Bionic Reading ownership state is not an object.");
  const schema = (parsed as { schemaVersion?: unknown }).schemaVersion;
  if (schema !== 1) throw new UnsupportedStateSchemaError(schema);
  if (!Array.isArray((parsed as { effects?: unknown }).effects)) {
    throw new CorruptStateError("Bionic Reading ownership state has no valid effects inventory.");
  }
  return parsed as InstallationState;
}
