import type { Stats } from "node:fs";
import { lstat, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { runtimeRoot } from "./runtime-paths.js";

export const entryAt = async (location: string): Promise<Stats | null> => {
  try {
    return await lstat(location);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

const owner = (entry: { uid: number }) => !process.getuid || entry.uid === process.getuid();

const sharedWrite = (mode: number) => /[2367]/u.test(mode.toString(8).slice(-2));

const safeMode = (mode: number, legacy = false) =>
  !process.getuid || (legacy ? !sharedWrite(mode) : mode % 0o100 === 0);

const checkTempDirectory = async () => {
  if (!process.getuid) {
    return;
  }

  const parent = path.dirname(runtimeRoot());
  const entry = await stat(parent);

  if (sharedWrite(entry.mode) && Math.floor(entry.mode / 0o1000) % 2 === 0) {
    throw new Error(`Unsafe temporary directory: ${parent}`);
  }
};

// Older releases could leave traversable directories. Only trust a legacy
// chain whose owner controls all writes. Never descend into another account's root.
export const trustedDirectory = async (directory: string, legacy = false): Promise<boolean> => {
  await checkTempDirectory();
  const entry = await entryAt(directory);

  if (!entry || (legacy && !owner(entry))) {
    return false;
  }

  if (!entry.isDirectory() || !owner(entry) || !safeMode(entry.mode, legacy)) {
    throw new Error(`Unsafe installer directory: ${directory}`);
  }

  return true;
};

export const prepareRuntimeRoot = async (): Promise<void> => {
  const root = runtimeRoot();
  await checkTempDirectory();
  await mkdir(root, { recursive: true, mode: 0o700 });

  if (!(await trustedDirectory(root))) {
    throw new Error(`Missing installer directory: ${root}`);
  }
};

export const privateFile = async (location: string): Promise<boolean | undefined> => {
  const entry = await entryAt(location);

  return entry?.isFile() === true && owner(entry) && safeMode(entry.mode);
};
