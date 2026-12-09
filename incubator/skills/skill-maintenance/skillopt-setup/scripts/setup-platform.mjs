import { spawnSync } from "node:child_process";
import { redact } from "./run-summary-files.mjs";

const run = function run(root, command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || root,
    encoding: "utf-8",
    stdio: options.inherit ? "inherit" : "pipe",
    timeout: options.timeout || 600_000,
  });

  if (result.status !== 0) {
    const output = redact([result.stdout, result.stderr].filter(Boolean).join("\n"));
    throw new Error(`${command} ${args.join(" ")} failed\n${output}`);
  }

  return redact(result.stdout || result.stderr || "");
};

const readCommand = function readCommand(root, command, args = [], options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || root,
    encoding: "utf-8",
    timeout: options.timeout || 30_000,
  });

  return {
    ok: result.status === 0,
    stdout: redact(result.stdout || ""),
    stderr: redact(result.stderr || ""),
  };
};

const locateCommand = function locateCommand(command, commandResult) {
  return process.platform === "win32"
    ? commandResult("where", [command])
    : commandResult("sh", ["-lc", `command -v ${command}`]);
};

const commandPath = function commandPath(command, commandResult) {
  const result = locateCommand(command, commandResult);
  const [first] = result.stdout.split(/\r?\n/u);

  return result.ok ? first || null : null;
};

const detectDrawioCli = function detectDrawioCli(commandResult) {
  for (const command of ["drawio", "diagrams.net"]) {
    const found = commandPath(command, commandResult);

    if (found) {
      return { installed: true, command, path: found };
    }
  }

  return { installed: false, command: null, path: null };
};

export const createSetupPlatform = function createSetupPlatform(root) {
  const result = (command, args, options) => readCommand(root, command, args, options);

  return {
    run: (command, args, options) => run(root, command, args, options),
    commandResult: result,
    commandExists: (command) => locateCommand(command, result).ok,
    detectDrawioCli: () => detectDrawioCli(result),
  };
};
