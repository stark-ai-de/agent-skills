import { realpath } from "node:fs/promises";
import path from "node:path";

const resolveParent = async (candidate: string, suffix: string): Promise<string> => {
  try {
    return path.join(await realpath(candidate), suffix);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      throw error;
    }

    const parent = path.dirname(candidate);

    if (parent === candidate) {
      throw error;
    }

    return await resolveParent(parent, path.join(path.basename(candidate), suffix));
  }
};

export const canonicalRoot = async (root: string): Promise<string> =>
  await resolveParent(path.resolve(root), "");
