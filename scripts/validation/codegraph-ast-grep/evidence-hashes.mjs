import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

export const walk = (dir) => {
  if (!fs.existsSync(dir)) {
    return [];
  }

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    return entry.isDirectory() ? walk(full) : [full];
  });
};

const runtimeFiles = (dir, excluded) =>
  walk(dir).flatMap((file) => {
    if (!fs.lstatSync(file).isFile()) {
      return [];
    }

    const relativePath = path.relative(dir, file).split(path.sep).join("/");

    return excluded.has(relativePath) ? [] : [{ file, key: Buffer.from(relativePath, "utf-8") }];
  });

export const hashRuntimeCandidate = (dir, { excludedRelativePaths = [] } = {}) => {
  const hash = crypto.createHash("sha256");

  const files = runtimeFiles(dir, new Set(excludedRelativePaths)).toSorted((left, right) =>
    left.key.compare(right.key),
  );

  const delimiter = Buffer.from([0]);

  for (const { file, key } of files) {
    hash.update(key);
    hash.update(delimiter);
    hash.update(fs.readFileSync(file));
    hash.update(delimiter);
  }

  return hash.digest("hex");
};
