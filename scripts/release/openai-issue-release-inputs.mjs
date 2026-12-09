import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { resolveTagCommit } from "../lib/github-release-reconciliation.mjs";

const COMMIT_PATTERN = /^[0-9a-f]{40}$/u;

const commandResult = function commandResult(command, args, { binary = false } = {}) {
  try {
    return execFileSync(command, args, {
      cwd: process.cwd(),
      encoding: binary ? null : "utf-8",
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr = error.stderr?.toString("utf-8") ?? "";
    throw new Error(`${command} ${args.join(" ")} failed: ${stderr.trim() || error.message}`, {
      cause: error,
    });
  }
};

export const ghJson = function ghJson(args) {
  const output = commandResult("gh", ["api", ...args]);

  try {
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`GitHub API returned invalid JSON: ${error.message}`, { cause: error });
  }
};

const ghBytes = function ghBytes(args) {
  return commandResult("gh", ["api", ...args], { binary: true });
};

export const readJsonFile = function readJsonFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(filePath), "utf-8"));
  } catch (error) {
    throw new Error(`Could not read release subject ${filePath}: ${error.message}`, {
      cause: error,
    });
  }
};

export const readJsonAtCommit = function readJsonAtCommit(commit, relativePath) {
  try {
    return JSON.parse(commandResult("git", ["show", `${commit}:${relativePath}`]));
  } catch (error) {
    throw new Error(
      `Could not read ${relativePath} at release commit ${commit}: ${error.message}`,
      { cause: error },
    );
  }
};

export const readTagCommit = function readTagCommit(repository, tag) {
  const response = ghJson([`repos/${repository}/git/ref/tags/${encodeURIComponent(tag)}`]);
  const object = response?.object;

  const commit = resolveTagCommit(
    object,
    (tagObjectSha) => ghJson([`repos/${repository}/git/tags/${tagObjectSha}`]).object,
  );

  if (!COMMIT_PATTERN.test(commit ?? "")) {
    throw new Error(`Release tag ${tag} did not resolve to a commit SHA`);
  }

  return commit;
};

export const subjectFromRelease = function subjectFromRelease(repository, release, releaseAsset) {
  const asset = releaseAsset(release, "release-subject.json");

  try {
    return JSON.parse(
      ghBytes([
        "-H",
        "Accept: application/octet-stream",
        `repos/${repository}/releases/assets/${asset.id}`,
      ]).toString("utf-8"),
    );
  } catch (error) {
    throw new Error(
      `Could not read release-subject.json for ${release.tag_name}: ${error.message}`,
      { cause: error },
    );
  }
};
