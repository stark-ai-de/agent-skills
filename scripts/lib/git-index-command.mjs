import { execFileSync } from "node:child_process";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";

const isString = new Ajv2020().compile({ type: "string" });

export const toPosix = function toPosix(relativePath) {
  return relativePath.split(path.sep).join("/");
};

export const assertSafeGitPath = function assertSafeGitPath(relative) {
  if (
    !isString(relative) ||
    !relative ||
    relative.includes("\0") ||
    relative.includes("\\") ||
    path.posix.isAbsolute(relative)
  ) {
    throw new Error(`[REP-001] unsafe git path: ${JSON.stringify(relative)}`);
  }

  if (relative.split("/").some((segment) => ["", ".", ".."].includes(segment))) {
    throw new Error(`[REP-001] unsafe git path: ${JSON.stringify(relative)}`);
  }

  return relative;
};

export const git = function git(root, args) {
  try {
    return execFileSync("git", args, {
      cwd: path.resolve(root),
      encoding: "utf-8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr = isString(error.stderr) ? error.stderr.trim() : "";
    throw new Error(`[REP-001] git ${args.join(" ")} failed: ${stderr || error.message}`, {
      cause: error,
    });
  }
};

export const decodeNulPaths = function decodeNulPaths(stdout) {
  return stdout.split("\0").filter(Boolean).map(assertSafeGitPath);
};
