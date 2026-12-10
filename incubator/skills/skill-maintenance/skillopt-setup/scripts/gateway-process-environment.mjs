import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const pathIsWithin = function pathIsWithin(candidate, root) {
  const relative = path.relative(root, candidate);

  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
};

const resolveExecutable = function resolveExecutable(command) {
  const names =
    process.platform === "win32" ? [command, `${command}.exe`, `${command}.cmd`] : [command];

  const candidates = command.includes(path.sep)
    ? names.map((name) => path.resolve(name))
    : (process.env.PATH || "")
        .split(path.delimiter)
        .flatMap((directory) => names.map((name) => path.join(directory, name)));

  for (const candidate of candidates) {
    try {
      return fs.realpathSync(candidate);
    } catch {
      // Continue through PATH candidates.
    }
  }

  return null;
};

const findRuntimeRoot = function findRuntimeRoot(executable) {
  let runtimePath = executable;

  for (let current = path.dirname(executable); ; current = path.dirname(current)) {
    const packageFile = path.join(current, "package.json");

    try {
      const packageJson = JSON.parse(fs.readFileSync(packageFile, "utf-8"));
      const packageName = String(packageJson.name || "");

      if (packageName === "@openai/codex" || packageName.startsWith("@openai/codex-")) {
        runtimePath = current;
        break;
      }
    } catch {
      // This directory is not a matching package root.
    }

    const parent = path.dirname(current);

    if (parent === current) {
      break;
    }
  }

  return runtimePath;
};

const codexRuntimeReadPath = function codexRuntimeReadPath(command) {
  const executable = resolveExecutable(command);

  if (!executable) {
    return null;
  }

  const runtimePath = findRuntimeRoot(executable);

  const home = process.env.HOME ? path.resolve(process.env.HOME) : null;

  const forbiddenRoots = [
    home ? path.join(home, ".codex") : null,
    process.env.CODEX_HOME ? path.resolve(process.env.CODEX_HOME) : null,
  ].filter(Boolean);

  if (
    runtimePath === path.parse(runtimePath).root ||
    runtimePath === home ||
    forbiddenRoots.some((root) => pathIsWithin(runtimePath, root))
  ) {
    return null;
  }

  return runtimePath;
};

export const gatewayFilesystemPermissions = function gatewayFilesystemPermissions(codexBinary) {
  const entries = ['":minimal"="read"', '":workspace_roots"={"."="deny"}'];
  const runtimePath = codexRuntimeReadPath(codexBinary);

  if (runtimePath) {
    entries.push(`${JSON.stringify(runtimePath)}="read"`);
  }

  return `{${entries.join(",")}}`;
};

export const gatewayShellEnvironment = function gatewayShellEnvironment(invocation) {
  const values = {
    HOME: invocation.cwd,
    PATH: process.env.PATH || "",
    TMPDIR: os.tmpdir(),
    TMP: os.tmpdir(),
    TEMP: os.tmpdir(),
  };

  for (const key of ["LANG", "LC_ALL", "LC_CTYPE", "TERM", "NO_COLOR"]) {
    if (process.env[key]) {
      values[key] = process.env[key];
    }
  }

  return `{${Object.entries(values)
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${JSON.stringify(key)}=${JSON.stringify(value)}`)
    .join(",")}}`;
};

export const buildSafeEnv = function buildSafeEnv() {
  const env = {};

  for (const key of [
    "HOME",
    "PATH",
    "USER",
    "LOGNAME",
    "SHELL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "LANG",
    "LC_ALL",
    "TERM",
    "CODEX_HOME",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
  ]) {
    if (process.env[key]) {
      env[key] = process.env[key];
    }
  }

  return env;
};
