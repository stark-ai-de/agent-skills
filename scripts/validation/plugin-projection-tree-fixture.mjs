import fs from "node:fs";
import path from "node:path";

const readEntries = (directory) => {
  try {
    return fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
};

export const treeContains = (root, relativePosix) => {
  if (!fs.existsSync(root)) {
    return false;
  }

  const needle = relativePosix.split("/").join(path.sep);
  const basename = path.basename(needle);
  const stack = [root];

  while (stack.length > 0) {
    const current = stack.pop();

    for (const entry of readEntries(current)) {
      const file = path.join(current, entry.name);

      if (file.endsWith(needle) || entry.name === basename) {
        return true;
      }

      if (entry.isDirectory()) {
        stack.push(file);
      }
    }
  }

  return false;
};
