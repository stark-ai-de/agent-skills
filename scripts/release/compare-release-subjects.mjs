#!/usr/bin/env node
import { argument } from "../lib/release-cli-arguments.mjs";
import { compareSemver } from "./release-intent-versions.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { comparePublished } from "../lib/release-published-assets.mjs";
import { HISTORICAL_RELEASES, RELEASE_SUBJECT_FILE } from "../lib/release-subject.mjs";
import { validateReleaseSubjectFile } from "../lib/release-subject-validation.mjs";

const parseArgs = function parseArgs(argv) {
  const tag = argument(argv, "--tag") ?? process.env.RELEASE_TAG;
  const packageStatus = argument(argv, "--package-status") ?? process.env.PACKAGE_STATUS;
  const releaseSha = argument(argv, "--release-sha") ?? process.env.RELEASE_SHA;
  const subjectsDir = argument(argv, "--subjects-dir");
  const publishedDir = argument(argv, "--published-dir");
  const assetNamesFile = argument(argv, "--asset-names-file");
  const githubOutput = argument(argv, "--github-output");

  if (
    ![
      tag,
      packageStatus,
      releaseSha,
      subjectsDir,
      publishedDir,
      assetNamesFile,
      githubOutput,
    ].every(Boolean)
  ) {
    throw new Error(
      "Usage: compare-release-subjects.mjs --tag <tag> --release-sha <sha> --package-status <status> --subjects-dir <directory> --published-dir <directory> --asset-names-file <path> --github-output <path>",
    );
  }

  const versionMatch = /^v(?<version>[0-9]+\.[0-9]+\.[0-9]+)$/u.exec(tag);

  if (!versionMatch) {
    throw new Error(`Refusing non-release tag: ${tag}`);
  }

  if (!/^[0-9a-f]{40}$/u.test(releaseSha)) {
    throw new Error(`Release SHA must be a full 40-hex commit: ${releaseSha}`);
  }

  return {
    tag,
    packageStatus,
    releaseSha,
    releaseVersion: versionMatch[1],
    subjectsDir: path.resolve(subjectsDir),
    publishedDir: path.resolve(publishedDir),
    assetNamesFile: path.resolve(assetNamesFile),
    githubOutput: path.resolve(githubOutput),
  };
};

const appendOutput = function appendOutput(filePath, values) {
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
  fs.appendFileSync(filePath, `${lines.join("\n")}\n`);
};

const repositoryRoot = process.cwd();

try {
  const {
    tag,
    packageStatus,
    releaseSha,
    releaseVersion,
    subjectsDir,
    publishedDir,
    assetNamesFile,
    githubOutput,
  } = parseArgs(process.argv.slice(2));

  const output = {
    status: "blocked",
    published_openai_sha: "",
    published_skills_only_sha: "",
    published_portable_sha: "",
  };

  const historical = tag === "v0.19.1";
  const legacyTwoAsset = tag === "v0.20.1";
  const currentThreeAsset = compareSemver(releaseVersion, "0.21.0") >= 0;
  const supportedRelease = historical || legacyTwoAsset || currentThreeAsset;
  const expectedStatus = historical ? "not_applicable" : "pass";
  const pinnedHistoricalSha = HISTORICAL_RELEASES[tag];

  if (historical && releaseSha !== pinnedHistoricalSha) {
    console.error(`- ${tag} must resolve to pinned historical commit ${pinnedHistoricalSha}`);
  } else if (!supportedRelease) {
    console.error(`- ${tag} is not a supported published release boundary`);
  } else if (packageStatus === expectedStatus) {
    const subjectFile = path.join(subjectsDir, RELEASE_SUBJECT_FILE);

    const validation = validateReleaseSubjectFile(subjectFile, {
      schemaPath: path.join(
        repositoryRoot,
        "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
      ),
      subjectDirectory: subjectsDir,
      validateSubjectFiles: !historical,
      expected: {
        sourceRevision: releaseSha,
        sourceTag: tag,
        ...(!historical && { sourceState: "clean" }),
        releaseVersion,
        status: expectedStatus,
      },
    });

    if (validation.errors.length > 0) {
      console.error(validation.errors.map((error) => `- ${error}`).join("\n"));
    } else if (historical) {
      output.status = "not_applicable";
    } else {
      comparePublished(
        validation.document,
        {
          tag,
          assetNamesFile,
          publishedDir,
          currentThreeAsset,
          releaseSha,
          releaseVersion,
        },
        output,
      );
    }
  }

  appendOutput(githubOutput, output);
  console.log(`Release subject comparison: ${output.status}`);
} catch (error) {
  console.error(`Release subject comparison failed: ${error.message}`);
  process.exitCode = 1;
}
