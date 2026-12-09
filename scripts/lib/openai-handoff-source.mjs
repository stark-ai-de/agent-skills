import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { resolveTagCommit } from "./github-release-reconciliation.mjs";

const COMMIT_PATTERN = /^[0-9a-f]{40}$/u;

const argument = (argv, name) => {
  const index = argv.indexOf(name);
  const value = index === -1 ? null : (argv[index + 1] ?? null);

  return value && !value.startsWith("--") ? value : null;
};

export const parseArgs = (argv) => {
  const [mode] = argv;

  const repository = argument(argv, "--repository");
  const tag = argument(argv, "--tag");
  const releaseSha = argument(argv, "--release-sha");

  if (!["plan", "apply"].includes(mode) || !repository || !tag || !releaseSha) {
    throw new Error(
      "Usage: reconcile-openai-plugin-issue.mjs <plan|apply> --repository <owner/repo> --tag <vX.Y.Z> --release-sha <sha> [--subject-file <file>] [--github-output <file>]",
    );
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)) {
    throw new Error(`Invalid repository: ${repository}`);
  }

  if (!/^v\d+\.\d+\.\d+$/u.test(tag)) {
    throw new Error(`Invalid release tag: ${tag}`);
  }

  if (!COMMIT_PATTERN.test(releaseSha)) {
    throw new Error("Release SHA must be a full lowercase 40-hex commit");
  }

  return {
    mode,
    repository,
    tag,
    releaseSha,
    releaseVersion: tag.slice(1),
    profileId: argument(argv, "--profile"),
    subjectFile: argument(argv, "--subject-file"),
    githubOutput: argument(argv, "--github-output"),
  };
};

const commandResult = (command, args, { binary = false } = {}) => {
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

const ghJson = (args) => {
  const output = commandResult("gh", ["api", ...args]);

  try {
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`GitHub API returned invalid JSON: ${error.message}`, { cause: error });
  }
};

export const githubHandoffRequest = {
  json: ghJson,
  bytes: (args) => commandResult("gh", ["api", ...args], { binary: true }),
};

export const readJsonFile = (filePath) => {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(filePath), "utf-8"));
  } catch (error) {
    throw new Error(`Could not read release subject ${filePath}: ${error.message}`, {
      cause: error,
    });
  }
};

export const readJsonAtCommit = (commit, relativePath) => {
  try {
    return JSON.parse(commandResult("git", ["show", `${commit}:${relativePath}`]));
  } catch (error) {
    throw new Error(
      `Could not read ${relativePath} at release commit ${commit}: ${error.message}`,
      { cause: error },
    );
  }
};

export const readTagCommit = (repository, tag) => {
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
