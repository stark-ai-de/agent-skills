import { realpath } from "node:fs/promises";
import path from "node:path";

const resolveParent = async (candidate: string, suffix: string): Promise<string> => {
  try {
    return path.join(await realpath(candidate), suffix);
  } catch (error) {
    // SAFETY: Node filesystem errors expose `code`; unexpected errors are rethrown.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    const parent = path.dirname(candidate);

    if (parent === candidate) {
      throw error;
    }

    return resolveParent(parent, path.join(path.basename(candidate), suffix));
  }
};

export const canonicalRoot = (root: string): Promise<string> =>
  resolveParent(path.resolve(root), "");
