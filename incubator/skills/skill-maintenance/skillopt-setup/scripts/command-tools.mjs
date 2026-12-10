import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const execute = (command, args, options, configuration) => {
  const spawnOptions = {
    cwd: options.cwd || configuration.cwd,
    encoding: "utf-8",
    timeout: options.timeout || 30_000,
  };

  if (configuration.passEnv) {
    spawnOptions.env = options.env || process.env;
  }

  const result = spawnSync(command, args, spawnOptions);

  const report = {
    ok: result.status === 0,
    stdout: configuration.stdout(result.stdout || ""),
    stderr: configuration.stderr(result.stderr || ""),
  };

  if (configuration.includeStatus) {
    report.status = result.status;
  }

  return report;
};

const locateCommand = (command, commandResult) =>
  process.platform === "win32"
    ? commandResult("where", [command])
    : commandResult("sh", ["-lc", `command -v ${command}`]);

const commandPath = (command, commandResult) => {
  const result = locateCommand(command, commandResult);

  return result.ok ? result.stdout.split(/\r?\n/u)[0] || null : null;
};

const detectDrawioCli = (commandResult, displayPath) => {
  for (const command of ["drawio", "diagrams.net"]) {
    const found = commandPath(command, commandResult);

    if (found) {
      return { installed: true, command, path: displayPath(found) };
    }
  }

  return { installed: false, command: null, path: null };
};

const resolveUvCommand = (commandResult) => {
  if (locateCommand("uv", commandResult).ok) {
    return "uv";
  }

  const home = process.env.HOME || process.env.USERPROFILE;

  if (!home) {
    return null;
  }

  const executable = process.platform === "win32" ? "uv.exe" : "uv";
  const candidates = [".local", ".cargo"].map((dir) => path.join(home, dir, "bin", executable));

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
};

export const createCommandTools = (configuration) => {
  const settings = {
    stdout: (text) => text.trim(),
    stderr: (text) => text.trim(),
    displayPath: (text) => text,
    ...configuration,
  };

  const commandResult = (command, args = [], options = {}) =>
    execute(command, args, options, settings);

  return {
    commandResult,
    commandExists: (command) => locateCommand(command, commandResult).ok,
    detectDrawioCli: () => detectDrawioCli(commandResult, settings.displayPath),
    resolveUvCommand: () => resolveUvCommand(commandResult),
  };
};
