import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const redactReference = (word) =>
  /auth|token|credential/u.test(word.toLowerCase()) ? "[redacted-auth-reference]" : word;

export const redactReadinessText = (text, root) =>
  String(text)
    .replaceAll(path.resolve(process.env.HOME || root), "~")
    .replaceAll(/sk-[A-Za-z0-9_-]{20,}/gu, "[redacted-token]")
    .replaceAll(/[A-Za-z0-9_./-]+/gu, redactReference);

export const supportsPython = function supportsPython(version) {
  const match = /Python\s+(?<major>\d+)\.(?<minor>\d+)(?:\.\d+)?/u.exec(version);

  if (!match) {
    return false;
  }

  const major = Number(match.groups.major);
  const minor = Number(match.groups.minor);

  return major > 3 || (major === 3 && minor >= 10);
};

export const resolveUvCommand = function resolveUvCommand(commandExists) {
  if (commandExists("uv")) {
    return "uv";
  }

  const home = process.env.HOME || process.env.USERPROFILE;

  if (!home) {
    return null;
  }

  const name = process.platform === "win32" ? "uv.exe" : "uv";

  const candidates = [
    path.join(home, ".local", "bin", name),
    path.join(home, ".cargo", "bin", name),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
};

export const createReadinessPlatform = (root, { redactPaths = true } = {}) => {
  const redact = (text) => redactReadinessText(text, root);

  const commandResult = (command, args = [], options = {}) => {
    const result = spawnSync(command, args, {
      cwd: options.cwd || root,
      encoding: "utf-8",
      timeout: options.timeout || 30_000,
      env: options.env || process.env,
    });

    return {
      ok: result.status === 0,
      status: result.status,
      stdout: (result.stdout || "").trim(),
      stderr: redact((result.stderr || "").trim()),
    };
  };

  const locateCommand = (command) =>
    process.platform === "win32"
      ? commandResult("where", [command])
      : commandResult("sh", ["-lc", `command -v ${command}`]);

  const commandExists = (command) => locateCommand(command).ok;

  const detectDrawioCli = () => {
    for (const command of ["drawio", "diagrams.net"]) {
      const result = locateCommand(command);
      const [found] = result.ok ? result.stdout.split(/\r?\n/u) : [];

      if (found) {
        return { installed: true, command, path: redactPaths ? redact(found) : found };
      }
    }

    return { installed: false, command: null, path: null };
  };

  const resolveUv = () => resolveUvCommand(commandExists);

  return { commandResult, commandExists, detectDrawioCli, resolveUvCommand: resolveUv, redact };
};

export const recordedSkillOptCommit = function recordedSkillOptCommit(skillOptPath, commitPath) {
  if (fs.existsSync(commitPath)) {
    const recorded = fs.readFileSync(commitPath, "utf-8").trim();

    if (/^[a-f0-9]{40}$/iu.test(recorded)) {
      return recorded;
    }
  }

  const head = path.join(skillOptPath, ".git/HEAD");

  if (!fs.existsSync(head)) {
    return null;
  }

  const value = fs.readFileSync(head, "utf-8").trim();

  if (!value.startsWith("ref: ")) {
    return value;
  }

  const refFile = path.join(skillOptPath, ".git", value.slice(5));

  return fs.existsSync(refFile) ? fs.readFileSync(refFile, "utf-8").trim() : value;
};

