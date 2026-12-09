import { argument } from "../lib/release-cli-arguments.mjs";
import fs from "node:fs";
import path from "node:path";

const COMMIT_PATTERN = /^[0-9a-f]{40}$/u;

export const parseArgs = function parseArgs(argv) {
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

export const appendGithubOutput = function appendGithubOutput(filePath, result) {
  if (!filePath) {
    return;
  }

  fs.appendFileSync(
    path.resolve(filePath),
    `${[
      `status=${result.status}`,
      `reason=${result.reason}`,
      `plugin_version_changed=${result.pluginVersionChanged === true ? "true" : "false"}`,
      `marker=${result.marker}`,
      `issue_url=${result.issue?.url ?? ""}`,
      `issue_state=${result.issue?.state ?? ""}`,
    ].join("\n")}\n`,
  );
};
