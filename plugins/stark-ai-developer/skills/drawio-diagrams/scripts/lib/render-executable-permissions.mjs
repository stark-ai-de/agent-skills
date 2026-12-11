import fs from "node:fs";

export const hasExecutePermission = function hasExecutePermission(mode) {
  // The low three octal digits are the owner, group, and other permission bits.
  return /[1357]/u.test(mode.toString(8).slice(-3));
};

export const classifyWindowsCandidate = function classifyWindowsCandidate(original, platform) {
  let windowsExists = false;
  let windowsExecutable = false;

  try {
    const windowsStat = fs.statSync(original);
    windowsExists = windowsStat.isFile();
    windowsExecutable =
      windowsExists && (platform === "win32" || hasExecutePermission(windowsStat.mode));
  } catch {
    // A Windows path may be a raw/manual candidate even when unavailable here.
  }

  return {
    input: original,
    command: original,
    resolvedPath: original,
    terminalPath: original,
    chain: [],
    source: "windows-path",
    executable: windowsExecutable,
    stale: !windowsExists,
    wrapper: true,
    windows: true,
    wrapperReasons: ["Windows executable/path"],
    wrapperTarget: null,
    fileKind: "windows-executable",
    crossBoundary: platform !== "win32",
    shebang: null,
    diagnostics: [
      windowsExists
        ? "Windows-native path is retained for raw/manual export only"
        : "Windows-native path is not available in this environment",
    ],
  };
};

export const candidateAvailable = function candidateAvailable(
  candidate,
  unprobedProperty = "windows",
) {
  if (!candidate?.executable || candidate.stale) {
    return false;
  }

  if (candidate.ambiguous) {
    return false;
  }

  return candidate[unprobedProperty] ? true : candidate.versionProbeStatus === 0;
};
