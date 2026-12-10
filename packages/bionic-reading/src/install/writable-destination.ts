import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import path from "node:path";

// In octal Unix modes, these digits grant write access to the owner, group, or others.
const hasWritePermission = (mode: number) => /[2367]/u.test(mode.toString(8).slice(-3));

const missing = (error: Error) => "code" in error && error.code === "ENOENT";

const writable = async (location: string, directory: boolean): Promise<boolean> => {
  try {
    const info = await stat(location);

    if (directory !== info.isDirectory() || !hasWritePermission(info.mode)) {
      return false;
    }

    await access(location, constants.W_OK);

    if (directory) {
      await access(location, constants.X_OK);
    }

    return true;
  } catch (error) {
    if (error instanceof Error && missing(error)) {
      return !directory || (await writableParent(location));
    }

    return false;
  }
};

const writableParent = async (location: string): Promise<boolean> => {
  const parent = path.dirname(location);

  return parent !== location && (await writable(parent, true));
};

export const writableDestination = async (file: string): Promise<boolean> => {
  const permissions = await Promise.all([
    writable(file, false),
    writable(path.dirname(file), true),
  ]);

  return permissions.every(Boolean);
};
