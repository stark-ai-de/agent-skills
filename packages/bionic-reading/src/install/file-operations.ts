import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readlink, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { canonicalRoot } from "./canonical-root.js";

const existingMode = async (file: string) => {
  try {
    const previous = await stat(file);

    return previous.mode % 0o1000;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return 0o600;
    }

    throw error;
  }
};

export const atomicWrite = async (file: string, value: Buffer | null): Promise<void> => {
  if (value === null) {
    await rm(file, { force: true });

    return;
  }

  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.bionic-${randomUUID()}.tmp`;
  const mode = await existingMode(file);
  const handle = await open(temporary, "wx", 0o600);

  try {
    try {
      await handle.writeFile(value);
      await handle.chmod(mode);
    } finally {
      await handle.close();
    }

    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
};

export const fileDestination = async (candidate: string): Promise<string> => {
  let destination = candidate;

  try {
    const entry = await lstat(candidate);

    if (entry.isSymbolicLink()) {
      destination = path.resolve(path.dirname(candidate), await readlink(candidate));
    }
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      throw error;
    }
  }

  return await canonicalRoot(destination);
};

export const insideProfile = async (candidate: string, root: string): Promise<boolean> => {
  const resolved = await fileDestination(candidate);
  const relative = path.relative(root, resolved);

  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};
