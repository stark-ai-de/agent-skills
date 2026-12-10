import { existsSync } from "node:fs";
import path from "node:path";

export const findRepoRoot = () => {
  const cwd = process.cwd();

  if (existsSync(path.join(cwd, "skills")) && existsSync(path.join(cwd, "incubator"))) {
    return cwd;
  }

  return path.resolve(cwd, "..");
};
