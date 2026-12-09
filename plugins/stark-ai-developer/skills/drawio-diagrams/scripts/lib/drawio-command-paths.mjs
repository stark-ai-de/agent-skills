import fs from "node:fs";
import path from "node:path";

const WINDOWS_PATH_RE = /(?:^[A-Za-z]:[\\/]|^\\\\|(?:^|[\\/])[Mm][Nn][Tt][\\/]?[a-zA-Z][\\/])/u;

export const WINDOWS_EXECUTABLE_RE = /\.exe(?:$|[\\/])/iu;

export const isWindowsPath = (value) => WINDOWS_PATH_RE.test(String(value || ""));

export const splitCommandPath = (value, platform) =>
  value.split(platform === "win32" ? ";" : path.delimiter).filter(Boolean);

const windowsSystemProfiles = new Set([
  "all users",
  "default",
  "default user",
  "public",
  "defaultapppool",
  "wdagutilityaccount",
]);

const discoverWindowsDrawioPaths = (root) => {
  let entries;

  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }

  const profiles = [];

  for (const entry of entries) {
    if (entry.isDirectory() && !windowsSystemProfiles.has(entry.name.trim().toLowerCase())) {
      profiles.push(
        path.join(root, entry.name, "AppData", "Local", "Programs", "draw.io", "drawio.exe"),
      );
    }
  }

  return profiles;
};

const nativeCandidatePaths = (pathValue, platform) => {
  const names =
    platform === "win32" ? ["drawio.exe", "diagrams.net.exe"] : ["drawio", "diagrams.net"];

  return splitCommandPath(pathValue, platform).flatMap((part) =>
    names.map((name) => path.join(part, name)),
  );
};

const windowsCandidatePaths = (root, platform, user) => {
  const profiles = platform === "win32" ? [] : discoverWindowsDrawioPaths(root);

  return user
    ? [`${root}/${user}/AppData/Local/Programs/draw.io/draw.io.exe`, ...profiles]
    : profiles;
};

export const pathCandidates = ({
  env = process.env,
  pathValue = process.env.PATH || "",
  platform = process.platform,
  windowsUsersRoot = "/mnt/c/Users",
} = {}) => [
  ...new Set([
    ...nativeCandidatePaths(pathValue, platform),
    "/Applications/draw.io.app/Contents/MacOS/draw.io",
    "C:\\Program Files\\draw.io\\draw.io.exe",
    "/mnt/c/Program Files/draw.io/draw.io.exe",
    ...windowsCandidatePaths(windowsUsersRoot, platform, env.USER),
  ]),
];
