#!/usr/bin/env node
import { argument } from "../lib/release-cli-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { releaseRecoverySubjectErrors } from "../lib/release-recovery-subjects.mjs";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import { RELEASE_SUBJECT_FILE } from "../lib/release-subject.mjs";
import { validateReleaseSubjectFile } from "../lib/release-subject-validation.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const schemaPath = path.join(
  repositoryRoot,
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
);

const exactFileBytesEqual = function exactFileBytesEqual(left, right) {
  if (!fs.existsSync(left) || !fs.existsSync(right)) {
    return false;
  }

  const leftStat = fs.statSync(left);
  const rightStat = fs.statSync(right);

  if (!leftStat.isFile() || !rightStat.isFile() || leftStat.size !== rightStat.size) {
    return false;
  }

  return fs.readFileSync(left).equals(fs.readFileSync(right));
};

const recoveryArguments = (argv) => {
  const [originDirectory, candidateDirectory] = ["--origin-dir", "--candidate-dir"].map((flag) => {
    const value = argument(argv, flag);

    return value ? path.resolve(value) : null;
  });

  const originSha = argument(argv, "--origin-sha");
  const candidateSha = argument(argv, "--candidate-sha");
  const releaseVersion = argument(argv, "--release-version");
  const pluginVersion = argument(argv, "--plugin-version");
  const archiveProfile = argument(argv, "--archive-profile");

  const directories = [originDirectory, candidateDirectory];

  const valid = [
    [originSha, candidateSha].every((sha) => /^[0-9a-f]{40}$/u.test(sha)),
    originSha !== candidateSha,
    [releaseVersion, pluginVersion].every((version) => /^\d+\.\d+\.\d+$/u.test(version)),
    Boolean(archiveProfile),
    directories.every(
      (directory) => directory && fs.existsSync(directory) && fs.statSync(directory).isDirectory(),
    ),
  ];

  if (!valid.every(Boolean)) {
    throw new Error(
      "Usage: verify-release-recovery-subjects.mjs --origin-dir <dir> --candidate-dir <dir> --origin-sha <sha> --candidate-sha <sha> --release-version <version> --plugin-version <version> --archive-profile <profile>",
    );
  }

  return {
    originDirectory,
    candidateDirectory,
    originSha,
    candidateSha,
    releaseVersion,
    pluginVersion,
    archiveProfile,
  };
};

export const runCli = function runCli(argv = process.argv.slice(2)) {
  const {
    originDirectory,
    candidateDirectory,
    originSha,
    candidateSha,
    releaseVersion,
    pluginVersion,
    archiveProfile,
  } = recoveryArguments(argv);

  const expected = (sourceRevision) => ({
    sourceRevision,
    sourceState: "clean",
    releaseVersion,
    pluginVersion,
    archiveProfile,
    status: "pass",
  });

  const loadSubject = (directory, revision) =>
    validateReleaseSubjectFile(path.join(directory, RELEASE_SUBJECT_FILE), {
      schemaPath,
      subjectDirectory: directory,
      expected: expected(revision),
    });

  const origin = loadSubject(originDirectory, originSha);
  const candidate = loadSubject(candidateDirectory, candidateSha);

  const errors = [
    ...origin.errors.map((error) => `origin: ${error}`),
    ...candidate.errors.map((error) => `candidate: ${error}`),
  ];

  if (origin.document && candidate.document) {
    errors.push(...releaseRecoverySubjectErrors(origin.document, candidate.document));
  }

  for (const archive of releaseAssetNamesForTag(`v${releaseVersion}`).filter((name) =>
    name.endsWith(".zip"),
  )) {
    if (
      !exactFileBytesEqual(
        path.join(originDirectory, archive),
        path.join(candidateDirectory, archive),
      )
    ) {
      errors.push(`${archive} differs between origin and replacement Validate artifacts`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`release recovery subjects failed: ${[...new Set(errors)].join("; ")}`);
  }

  console.log(
    `Release recovery subjects are payload-equivalent for ${releaseVersion}; only source revision advances from ${originSha} to ${candidateSha}.`,
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    runCli();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
