#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import valid from "semver/functions/valid.js";

import { pluginArtifactPaths } from "../lib/release-plugin-artifacts.mjs";
import { PLUGIN_SOURCE_PATH } from "../lib/release-descriptor-paths.mjs";
import { openAiIdentityFromSource } from "../lib/openai-listing-identity.mjs";
import { listingForOpenAiIdentity } from "../lib/openai-profiles.mjs";
import { appendGithubOutput, parseArgs } from "./openai-issue-cli-io.mjs";
import {
  assertPublicListing,
  createIssuePlan,
  resolveExistingIssuePlan,
} from "./openai-issue-plan-content.mjs";
import {
  assertNoConcurrentPublication,
  listAllIssues,
  postReleaseIssue,
} from "./openai-issue-github.mjs";
import { selectHandoffVersions } from "./openai-issue-handoff-versions.mjs";
import {
  ghJson,
  readJsonAtCommit,
  readJsonFile,
  readTagCommit,
  subjectFromRelease,
} from "./openai-issue-release-inputs.mjs";
import { previousReleaseForIdentity } from "./openai-issue-release-history.mjs";
import { openAiIssueMarker } from "../lib/openai-worksheet.mjs";
import { validateReleaseSubjectDocument } from "../lib/release-subject-validation.mjs";
import { RELEASE_SUBJECT_SCHEMA_PATH } from "../lib/release-subject-files.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const ISSUE_TITLE = "Release OpenAI Plugin";

const ISSUE_MARKER_PATTERN =
  /^<!-- openai-plugin-release:(?<pluginId>[A-Za-z0-9_.-]+)@(?<version>[0-9]+\.[0-9]+\.[0-9]+) -->$/u;

const releaseAsset = function releaseAsset(release, name) {
  const matches = Array.isArray(release?.assets)
    ? release.assets.filter((asset) => asset?.name === name)
    : [];

  if (matches.length !== 1) {
    throw new Error(`Release ${release?.tag_name ?? "(unknown)"} must contain exactly one ${name}`);
  }

  return matches[0];
};

export const applyOpenAiReleasePlan = function applyOpenAiReleasePlan(
  context,
  { jsonRequest = ghJson, currentRunId = process.env.GITHUB_RUN_ID ?? "" } = {},
) {
  const currentIssues = listAllIssues(context.repository, jsonRequest);
  const currentPlan = buildOpenAiReleasePlan({ ...context, issues: currentIssues });

  if (currentPlan.status === "noop") {
    return currentPlan;
  }

  assertNoConcurrentPublication(context.repository, jsonRequest, currentRunId);

  return postReleaseIssue(context.repository, currentPlan, jsonRequest);
};

const validateCurrentSubject = function validateCurrentSubject(subject, options) {
  const errors = validateReleaseSubjectDocument(subject, {
    schemaPath: path.join(repositoryRoot, RELEASE_SUBJECT_SCHEMA_PATH),
    expected: {
      sourceRevision: options.releaseSha,
      sourceState: "clean",
      releaseVersion: options.releaseVersion,
      status: "pass",
    },
    validateSubjectFiles: false,
  });

  if (errors.length > 0) {
    throw new Error(`Release subject is invalid: ${errors.join("; ")}`);
  }

  if (!valid(subject.pluginVersion)) {
    throw new Error("Release subject pluginVersion is invalid");
  }

  return subject;
};

export const buildOpenAiReleasePlan = function buildOpenAiReleasePlan({
  repository,
  tag,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues,
  profileId,
}) {
  assertPublicListing(listing);

  const { currentVersion, previousVersion, selectedArchive } = selectHandoffVersions({
    listing,
    subject,
    previousRelease,
    previousSubject,
    profileId,
  });

  const marker = openAiIssueMarker(listing.plugin.name, currentVersion);

  const existingPlan = resolveExistingIssuePlan({
    issues,
    marker,
    currentVersion,
    previousVersion,
  });

  if (existingPlan) {
    return existingPlan;
  }

  return createIssuePlan({
    repository,
    tag,
    releaseSha,
    release,
    listing,
    subject,
    selectedArchive,
    previousVersion,
    currentVersion,
    marker,
    releaseAsset,
    issueTitle: ISSUE_TITLE,
  });
};

const readPublishedRelease = (options) => {
  const releasesPages = ghJson([
    "--paginate",
    "--slurp",
    `repos/${options.repository}/releases?per_page=100`,
  ]);

  const releases = releasesPages.flatMap((page) => (Array.isArray(page) ? page : []));
  const matching = releases.filter((release) => release?.tag_name === options.tag);

  if (matching.length !== 1) {
    throw new Error(`Expected exactly one published release for ${options.tag}`);
  }

  const [release] = matching;

  if (release.draft === true || release.prerelease === true) {
    throw new Error(`Release ${options.tag} is not a stable published release`);
  }

  return { releases, release };
};

const readCurrentContext = function readCurrentContext(options) {
  const listingPath = pluginArtifactPaths(process.cwd()).listing;
  const releaseSource = readJsonAtCommit(options.releaseSha, PLUGIN_SOURCE_PATH);

  const listing = listingForOpenAiIdentity(
    readJsonAtCommit(options.releaseSha, listingPath),
    openAiIdentityFromSource(releaseSource, options.profileId),
  );

  const tagCommit = readTagCommit(options.repository, options.tag);

  if (tagCommit !== options.releaseSha) {
    throw new Error(`release tag ${options.tag} does not point to ${options.releaseSha}`);
  }

  const { releases, release } = readPublishedRelease(options);

  const subject = validateCurrentSubject(
    options.subjectFile
      ? readJsonFile(options.subjectFile)
      : subjectFromRelease(options.repository, release, releaseAsset),
    options,
  );

  const { previousRelease, previousSubject } = previousReleaseForIdentity({
    releases,
    currentReleaseVersion: options.releaseVersion,
    pluginId: listing.plugin.name,
    legacyPluginId: releaseSource.pluginId,
    readValidatedSubject: (historicalRelease) => {
      const historicalSha = readTagCommit(options.repository, historicalRelease.tag_name);

      return validateCurrentSubject(
        subjectFromRelease(options.repository, historicalRelease, releaseAsset),
        {
          releaseSha: historicalSha,
          releaseVersion: historicalRelease.tag_name.slice(1),
        },
      );
    },
  });

  return {
    repository: options.repository,
    tag: options.tag,
    releaseSha: options.releaseSha,
    release,
    listing,
    subject,
    profileId: options.profileId,
    previousRelease,
    previousSubject,
    issues: listAllIssues(options.repository),
  };
};

export const runCli = function runCli(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const context = readCurrentContext(options);
  const plan = buildOpenAiReleasePlan(context);

  if (options.mode === "plan" || plan.status === "noop") {
    appendGithubOutput(options.githubOutput, plan);
    console.log(JSON.stringify(plan, null, 2));

    return plan;
  }

  const result = applyOpenAiReleasePlan(context);
  appendGithubOutput(options.githubOutput, result);
  console.log(JSON.stringify(result, null, 2));

  return result;
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    runCli();
  } catch (error) {
    console.error(`OpenAI plugin issue reconciliation failed: ${error.message}`);
    process.exitCode = 1;
  }
}

export { ISSUE_TITLE };

export { ISSUE_MARKER_PATTERN };
