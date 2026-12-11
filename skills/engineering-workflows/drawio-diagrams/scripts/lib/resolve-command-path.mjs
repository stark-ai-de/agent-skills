import fs from "node:fs";
import path from "node:path";

import { splitCommandPath } from "./drawio-command-paths.mjs";
import { hasExecutePermission } from "./render-executable-permissions.mjs";

const windowsPathExtensions = (pathext = process.env.PATHEXT) =>
  String(pathext || ".COM;.EXE;.BAT;.CMD")
    .split(";")
    .map((extension) => extension.trim().toLowerCase())
    .filter((extension) => /^\.[a-z0-9]+$/u.test(extension));

const executableNameCandidates = (value, platform, pathext) =>
  platform !== "win32" || path.extname(value)
    ? [value]
    : [value, ...windowsPathExtensions(pathext).map((extension) => `${value}${extension}`)];

const executableFile = (file, platform) => {
  try {
    const stat = fs.statSync(file);

    return stat.isFile() && (platform === "win32" || hasExecutePermission(stat.mode));
  } catch {
    return false;
  }
};

const findExecutable = (parts, names, direct, platform) => {
  for (const part of parts) {
    for (const name of names) {
      const candidate = direct ? name : path.join(part, name);

      if (executableFile(candidate, platform)) {
        return candidate;
      }
    }
  }

  return null;
};

export const resolveCommandPath = (
  command,
  { pathValue = process.env.PATH || "", platform = process.platform, pathext } = {},
) => {
  const value = String(command || "");

  if (!value) {
    return null;
  }

  const names = executableNameCandidates(value, platform, pathext);
  const direct = /[\\/]/u.test(value);
  const parts = direct ? [""] : splitCommandPath(pathValue, platform);

  return findExecutable(parts, names, direct, platform);
};
