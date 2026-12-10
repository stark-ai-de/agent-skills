import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

export const git = function git(args, allowFailure = false) {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trimEnd();
  } catch (error) {
    if (allowFailure) {
      return null;
    }

    throw error;
  }
};

const readCurrentFile = function readCurrentFile(file) {
  const full = path.join(root, file);

  return fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : null;
};

export const readGitFile = function readGitFile(ref, file) {
  try {
    return execFileSync("git", ["show", `${ref}:${file}`], {
      cwd: root,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
};

export const readTargetFile = function readTargetFile(file, headRef) {
  return headRef ? readGitFile(headRef, file) : readCurrentFile(file);
};

export const changedFiles = function changedFiles(baseRef, headRef) {
  const args = ["diff", "--name-only", "--no-renames", "--diff-filter=ACDMRT", baseRef];

  if (headRef) {
    args.push(headRef);
  }

  return git(args)
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean)
    .toSorted();
};
