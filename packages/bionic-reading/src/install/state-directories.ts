import { mkdir, readdir, rmdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { readOptional } from "./edits.js";
import { canonicalRoot } from "./canonical-root.js";
import { statePath } from "./state-paths.js";
import type { OperationReceipt } from "./state-types.js";
import type { Target } from "./target-types.js";

const marker = ".bionic-reading-directory-owner";

const directories = (target: Target) => {
  const leaf = path.dirname(statePath(target));
  const parent = path.dirname(leaf);

  return [leaf, parent, path.dirname(parent)];
};

export const prepareStateDirectory = async (target: Target): Promise<void> => {
  const candidates = directories(target);
  const leaf = path.dirname(statePath(target));
  const first = await mkdir(leaf, { recursive: true, mode: 0o700 });

  if (first !== undefined && first !== "") {
    const index = candidates.indexOf(first);
    const depth = index === -1 ? candidates.length : index + 1;
    await writeFile(path.join(leaf, marker), String(depth), { flag: "wx", mode: 0o600 });
  }
};

const removeEmpty = async (directory: string) => {
  try {
    await rmdir(directory);

    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      ["ENOENT", "ENOTEMPTY", "EEXIST"].includes(String(error.code))
    ) {
      return false;
    }

    throw error;
  }
};

const cleanStateDirectories = async (target: Target) => {
  const leaf = path.dirname(statePath(target));
  const file = path.join(leaf, marker);

  if (path.relative(await canonicalRoot(file), file) !== "") {
    return;
  }

  const bytes = await readOptional(file);
  const depth = ["1", "2", "3"].indexOf(bytes?.toString("utf-8") ?? "") + 1;

  if (!depth) {
    return;
  }

  const entries = await readdir(leaf);

  if (entries.length !== 1 || entries[0] !== marker) {
    return;
  }

  await unlink(file);

  const remove = async (remaining: string[]): Promise<void> => {
    const [directory, ...rest] = remaining;

    if (directory !== undefined && directory !== "" && (await removeEmpty(directory))) {
      await remove(rest);
    }
  };

  await remove(directories(target).slice(0, depth));
};

export const finishDirectoryCleanup = async (
  target: Target,
  result: OperationReceipt,
): Promise<OperationReceipt> => {
  if (result.status !== "removed") {
    return result;
  }

  try {
    await cleanStateDirectories(target);

    return result;
  } catch {
    return {
      ...result,
      status: "partial",
      conflicts: [
        ...result.conflicts,
        {
          code: "directory-cleanup-incomplete",
          target: path.dirname(statePath(target)),
          message: "The installation was removed, but the state directory could not be cleaned.",
        },
      ],
      nextActions: [
        ...result.nextActions,
        "Inspect the remaining state directory and preserve any personal files.",
      ],
    };
  }
};
