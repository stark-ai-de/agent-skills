import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const run = function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: repositoryRoot,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
};

export const outputValue = function outputValue(filePath, name) {
  const line = fs
    .readFileSync(filePath, "utf-8")
    .split("\n")
    .findLast((entry) => entry.startsWith(`${name}=`));

  return line?.slice(name.length + 1) ?? null;
};

export const git = function git(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
};
