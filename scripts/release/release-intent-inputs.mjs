import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

export function git(args, allowFailure = false) {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trimEnd();
  } catch (error) {
    if (allowFailure) {
      return null;
    }

    throw error;
  }
}

function readCurrentFile(file) {
  const full = path.join(root, file);

  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
}

export function readGitFile(ref, file) {
  try {
    return execFileSync("git", ["show", `${ref}:${file}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

export function readTargetFile(file, headRef) {
  return headRef ? readGitFile(headRef, file) : readCurrentFile(file);
}

export function changedFiles(baseRef, headRef) {
  const args = ["diff", "--name-only", "--no-renames", "--diff-filter=ACDMRT", baseRef];

  if (headRef) {
    args.push(headRef);
  }

  return git(args)
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean)
    .sort();
}
