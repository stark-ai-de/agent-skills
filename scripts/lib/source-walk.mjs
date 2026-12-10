import fs from "node:fs";
import path from "node:path";

export const walkFiles = (directory, predicate = () => true, options = {}) => {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      options.onSymlink?.(file);

      return [];
    }

    if (entry.isDirectory()) {
      return walkFiles(file, predicate, options);
    }

    return entry.isFile() && predicate(file) ? [file] : [];
  });
};

export const lstatIfPresent = (file) => {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return null;
  }
};
