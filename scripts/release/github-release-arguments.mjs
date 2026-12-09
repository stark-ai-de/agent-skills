import { argument } from "../lib/release-cli-arguments.mjs";
import path from "node:path";

export const parseArgs = function parseArgs(argv) {
  const [mode] = argv;
  const repository = argument(argv, "--repository");
  const tag = argument(argv, "--tag");
  const releaseSha = argument(argv, "--release-sha");
  const subjectsDirValue = argument(argv, "--subjects-dir");
  const notesFileValue = argument(argv, "--notes-file");

  const required = [repository, tag, releaseSha, subjectsDirValue, notesFileValue];

  if (!["plan", "apply"].includes(mode) || !required.every(Boolean)) {
    throw new Error(
      "Usage: reconcile-github-release.mjs <plan|apply> --repository <owner/repo> --tag <vX.Y.Z> --release-sha <sha> --subjects-dir <directory> --notes-file <file> [--github-output <file>]",
    );
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)) {
    throw new Error(`Invalid repository: ${repository}`);
  }

  if (!/^v\d+\.\d+\.\d+$/u.test(tag)) {
    throw new Error(`Invalid release tag: ${tag}`);
  }

  if (!/^[0-9a-f]{40}$/u.test(releaseSha)) {
    throw new Error("Release SHA must be a full lowercase 40-hex commit");
  }

  return {
    mode,
    repository,
    tag,
    releaseSha,
    releaseVersion: tag.slice(1),
    subjectsDir: path.resolve(subjectsDirValue),
    notesFile: path.resolve(notesFileValue),
    githubOutput: argument(argv, "--github-output"),
  };
};
