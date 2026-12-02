import { lstat, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { runtimeRoot } from "./state-paths.js";

export const entryAt = async (location: string) => {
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

const checkTempDirectory = async () => {
  if (!process.getuid) return;
  const parent = path.dirname(runtimeRoot());
  const entry = await stat(parent);
  if (entry.mode & 0o022 && !(entry.mode & 0o1000)) {
    throw new Error(`Unsafe temporary directory: ${parent}`);
  }
};

// Older releases could leave traversable directories. Only trust a legacy
// chain whose owner controls all writes. Never descend into another account's root.
export const trustedDirectory = async (directory: string, legacy = false) => {
  await checkTempDirectory();
  const entry = await entryAt(directory);
  if (!entry || (legacy && !owner(entry))) return false;
  if (
    !entry.isDirectory() ||
    !owner(entry) ||
    (process.getuid && entry.mode & (legacy ? 0o022 : 0o077))
  ) {
    throw new Error(`Unsafe installer directory: ${directory}`);
  }
  return true;
};

export const prepareRuntimeRoot = async () => {
  const root = runtimeRoot();
  await checkTempDirectory();
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (!(await trustedDirectory(root))) throw new Error(`Missing installer directory: ${root}`);
};

export const privateFile = async (location: string) => {
  const entry = await entryAt(location);
  return entry?.isFile() && owner(entry) && (!process.getuid || !(entry.mode & 0o077));
};
