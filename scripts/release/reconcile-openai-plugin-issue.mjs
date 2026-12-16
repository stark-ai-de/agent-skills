#!/usr/bin/env node
import { optionalProducts } from "../lib/optional-release-products.mjs";
import {
  parseArgs,
  readJsonAtCommit,
  readJsonFile,
  readTagCommit,
} from "../lib/openai-handoff-source.mjs";
import { runCliWhenInvoked } from "../lib/cli-entry.mjs";
import process from "node:process";

import { readPluginSourceRevision } from "../lib/plugin-source-revision.mjs";
import { listingArtifactPaths, listingIdentityFromSource } from "../lib/listing-identity.mjs";
import { openAiIdentityFromSource } from "../lib/openai-listing-identity.mjs";
import { listingForOpenAiIdentity } from "../lib/openai-profiles.mjs";
import { appendGithubOutput } from "./openai-issue-cli-io.mjs";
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
  subjectFromRelease,
  releaseAsset,
  validateCurrentSubject,
} from "./openai-issue-release-inputs.mjs";
import { previousReleaseForIdentity } from "./openai-issue-release-history.mjs";
import { openAiIssueMarker } from "../lib/openai-worksheet-release.mjs";

const ISSUE_TITLE = "Release OpenAI Plugin";

const ISSUE_MARKER_PATTERN =
  /^<!-- openai-plugin-release:(?<pluginId>[A-Za-z0-9_.-]+)@(?<version>[0-9]+\.[0-9]+\.[0-9]+) -->$/u;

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
    focus: Object.hasOwn(optionalProducts, profileId),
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

  const handoff = readHandoffListing(options, releases);

  return {
    repository: options.repository,
    tag: options.tag,
    releaseSha: options.releaseSha,
    release,
    ...handoff,
    subject,
    profileId: options.profileId,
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

export { ISSUE_TITLE };

export { ISSUE_MARKER_PATTERN };

const optionalHandoffListing = function optionalHandoffListing(releaseSha, product) {
  const descriptor = readPluginSourceRevision(process.cwd(), releaseSha, product.family).source;
  const { name, version, displayName } = descriptor;

  return {
    plugin: { name, version, displayName },
    publisher: { legalName: descriptor[product.publisherField] },
  };
};

const readHandoffListing = function readHandoffListing(options, releases) {
  if (Object.hasOwn(optionalProducts, options.profileId)) {
    return {
      listing: optionalHandoffListing(options.releaseSha, optionalProducts[options.profileId]),
    };
  }

  const { source: releaseSource } = readPluginSourceRevision(
    process.cwd(),
    options.releaseSha,
    "stark-ai-developer",
  );

  const listingPath = listingArtifactPaths(listingIdentityFromSource(releaseSource)).listing;

  const listing = listingForOpenAiIdentity(
    readJsonAtCommit(options.releaseSha, listingPath),
    openAiIdentityFromSource(releaseSource, options.profileId),
  );

  const previous = previousReleaseForIdentity({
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

  return { listing, ...previous };
};

await runCliWhenInvoked(import.meta.url, runCli, "OpenAI plugin issue reconciliation failed: ");
