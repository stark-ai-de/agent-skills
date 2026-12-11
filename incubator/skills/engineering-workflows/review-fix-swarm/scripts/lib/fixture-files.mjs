import fs from "node:fs";
import path from "node:path";

export const write = (dir, files) => {
  for (const [relative, source] of Object.entries(files)) {
    const target = path.join(dir, relative);

    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, source);
  }
};
