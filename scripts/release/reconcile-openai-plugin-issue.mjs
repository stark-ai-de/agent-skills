#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

import compare from "semver/functions/compare.js";
import valid from "semver/functions/valid.js";

import { pluginArtifactPaths, PLUGIN_SOURCE_PATH } from "../lib/release-descriptor.mjs";
import { openAiIdentityFromSource } from "../lib/listing-identity.mjs";
import { listingForOpenAiIdentity } from "../lib/openai-profiles.mjs";
import {
  githubHandoffRequest,
  parseArgs,
  readJsonAtCommit,
  readJsonFile,
  readTagCommit,
} from "../lib/openai-handoff-source.mjs";
import {
  matchingOpenAiReleaseIssues,
  openAiReleaseIssueReference,
} from "../lib/openai-release-handoff.mjs";
import {
  automatedReleaseVersionSupported,
  FIRST_AUTOMATED_RELEASE_VERSION,
} from "../lib/release-please.mjs";
import {
  openAiIssueMarker,
  renderOpenAiPackageHandoff,
  renderOpenAiSubmissionChecklist,
} from "../lib/openai-worksheet.mjs";
import { validateReleaseSubjectDocument } from "../lib/release-subject-validation.mjs";
import { optionalProducts } from "../lib/optional-release-products.mjs";
import { compareReleaseVersions } from "../lib/release-version-policy.mjs";
import { RELEASE_SUBJECT_SCHEMA_PATH } from "../lib/release-subject.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { json: ghJson, bytes: ghBytes } = githubHandoffRequest;

const ISSUE_TITLE = "Release OpenAI Plugin";
const ISSUE_MARKER_PATTERN =
  /^<!-- openai-plugin-release:([A-Za-z0-9_.-]+)@([0-9]+\.[0-9]+\.[0-9]+) -->$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function releaseAsset(release, name) {
  const matches = Array.isArray(release?.assets)
    ? release.assets.filter((asset) => asset?.name === name)
    : [];
  if (matches.length !== 1) {
    throw new Error(`Release ${release?.tag_name ?? "(unknown)"} must contain exactly one ${name}`);
  }
  return matches[0];
}

function subjectFromRelease(repository, release) {
  const asset = releaseAsset(release, "release-subject.json");
  try {
    return JSON.parse(
      ghBytes([
        "-H",
        "Accept: application/octet-stream",
        `repos/${repository}/releases/assets/${asset.id}`,
      ]).toString("utf8"),
    );
  } catch (error) {
    throw new Error(
      `Could not read release-subject.json for ${release.tag_name}: ${error.message}`,
    );
  }
}

export function listAllIssues(repository, jsonRequest = ghJson) {
  const pages = jsonRequest([
    "--paginate",
    "--slurp",
    `repos/${repository}/issues?state=all&per_page=100`,
  ]);
  return pages.flatMap((page) => (Array.isArray(page) ? page : []));
}

export function listActivePublicationRuns(repository, jsonRequest = ghJson) {
  const pages = jsonRequest([
    "--paginate",
    "--slurp",
    `repos/${repository}/actions/workflows/publish-release.yml/runs?per_page=100`,
  ]);
  const activeStatuses = new Set(["queued", "in_progress", "waiting", "requested", "pending"]);
  return pages
    .flatMap((page) => (Array.isArray(page?.workflow_runs) ? page.workflow_runs : []))
    .filter((run) => activeStatuses.has(run?.status));
}

export function concurrentPublicationRuns(runs, currentRunId = process.env.GITHUB_RUN_ID ?? "") {
  return (Array.isArray(runs) ? runs : []).filter(
    (run) => String(run?.id ?? "") !== String(currentRunId) && run?.status !== "completed",
  );
}

function assertNoConcurrentPublication(
  repository,
  jsonRequest = ghJson,
  currentRunId = process.env.GITHUB_RUN_ID ?? "",
) {
  const active = concurrentPublicationRuns(
    listActivePublicationRuns(repository, jsonRequest),
    currentRunId,
  );
  if (active.length > 0) {
    const ids = active.map((run) => String(run.id)).join(", ");
    throw new Error(
      `Another publication or release retry is active (${ids}); retry after it completes`,
    );
  }
}

export function applyOpenAiReleasePlan(
  context,
  { jsonRequest = ghJson, currentRunId = process.env.GITHUB_RUN_ID ?? "" } = {},
) {
  const currentIssues = listAllIssues(context.repository, jsonRequest);
  const currentPlan = buildOpenAiReleasePlan({ ...context, issues: currentIssues });
  if (currentPlan.status === "noop") {
    return currentPlan;
  }

  assertNoConcurrentPublication(context.repository, jsonRequest, currentRunId);
  const created = jsonRequest([
    "--method",
    "POST",
    `repos/${context.repository}/issues`,
    "-f",
    `title=${currentPlan.title}`,
    "-f",
    `body=${currentPlan.body}`,
  ]);
  return {
    ...currentPlan,
    status: "created",
    issue: {
      number: created.number ?? null,
      url: created.html_url ?? null,
      state: created.state ?? "open",
    },
  };
}

function stableReleaseVersion(tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "")) return null;
  const version = tag.slice(1);
  return automatedReleaseVersionSupported(version) ? version : null;
}

export function selectPreviousPluginRelease(releases, currentReleaseVersion) {
  const eligible = (Array.isArray(releases) ? releases : [])
    .filter(
      (release) =>
        release?.draft !== true &&
        release?.prerelease !== true &&
        stableReleaseVersion(release?.tag_name) &&
        compare(release.tag_name.slice(1), currentReleaseVersion) < 0,
    )
    .sort((left, right) => compare(right.tag_name.slice(1), left.tag_name.slice(1)));
  return eligible[0] ?? null;
}

export function previousReleaseForIdentity({
  releases,
  currentReleaseVersion,
  pluginId,
  legacyPluginId,
  readValidatedSubject,
}) {
  const remaining = [...releases];
  while (true) {
    const previousRelease = selectPreviousPluginRelease(remaining, currentReleaseVersion);
    if (!previousRelease) return { previousRelease: null, previousSubject: null };
    const previousSubject = readValidatedSubject(previousRelease);
    if (
      !previousSubject ||
      !valid(previousSubject.openaiProfile?.version ?? previousSubject.pluginVersion)
    ) {
      throw new Error(`Invalid historical subject for ${previousRelease.tag_name}`);
    }
    const historicalProfiles = [
      previousSubject.openaiProfile ?? {
        pluginId: legacyPluginId,
        version: previousSubject.pluginVersion,
      },
      ...(previousSubject.openaiSkillsOnlyProfile ? [previousSubject.openaiSkillsOnlyProfile] : []),
    ];
    if (historicalProfiles.some((profile) => profile.pluginId === pluginId))
      return { previousRelease, previousSubject };
    remaining.splice(remaining.indexOf(previousRelease), 1);
  }
}

function assertPublicListing(listing) {
  const publisher = listing?.publisher;
  if (!publisher || typeof publisher !== "object" || Array.isArray(publisher)) {
    throw new Error("release listing must contain a public publisher object");
  }
  const privateFields = Object.keys(publisher).filter((key) => key !== "legalName");
  if (privateFields.length > 0) {
    throw new Error(
      `release listing contains private publisher fields: ${privateFields.join(", ")}`,
    );
  }
  if (typeof publisher.legalName !== "string" || !publisher.legalName.trim()) {
    throw new Error("release listing publisher.legalName is missing");
  }
}

function validateCurrentSubject(subject, options) {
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
  if (errors.length > 0) throw new Error(`Release subject is invalid: ${errors.join("; ")}`);
  if (!valid(subject.pluginVersion)) throw new Error("Release subject pluginVersion is invalid");
  return subject;
}

function handoffReason(focus, previousVersion) {
  if (focus) return "selected_plugin_release";
  return previousVersion ? "plugin_version_changed" : "first_automated_plugin_release";
}

function selectHandoffSubject(subject, profileId) {
  const subjects = subject.subjects ?? {};
  if (Object.hasOwn(optionalProducts, profileId)) {
    const selected = (subject.optionalPlugins ?? {})[profileId];
    const selectedArchive = subjects[profileId];
    if (!selected || !selectedArchive) {
      throw new Error(`${profileId} was not selected for this release`);
    }
    return { selected, selectedArchive };
  }
  if (subject.schemaVersion >= 2 && profileId === "existing-skills-only") {
    return {
      selected: subject.openaiSkillsOnlyProfile,
      selectedArchive: subjects.openaiSkillsOnly,
    };
  }
  return { selected: subject.openaiProfile, selectedArchive: subjects.openai };
}

function renderHandoffBody(focus, listing, details) {
  if (focus) return renderOpenAiPackageHandoff(listing.plugin, details);
  const { repository, releaseSha } = details;
  return renderOpenAiSubmissionChecklist(listing, {
    ...details,
    firstPublicationUrl: `https://github.com/${repository}/blob/${releaseSha}/docs/listing/openai/${listing.canonicalPluginName ?? listing.plugin.name}-first-publication.md#composer-icon-handoff`,
  });
}

export function buildOpenAiReleasePlan({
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
  const focus = Object.hasOwn(optionalProducts, profileId);
  if (
    subject.schemaVersion >= 2 &&
    !focus &&
    !["existing-skills-only", "new-remote"].includes(profileId)
  ) {
    throw new Error("A multi-profile handoff requires an explicit selected profile");
  }
  const { selected, selectedArchive } = selectHandoffSubject(subject, profileId);
  const currentVersion = selected?.version ?? subject.pluginVersion;
  const currentName = selected?.pluginId ?? listing.plugin?.name;
  if (listing.plugin?.version !== currentVersion || listing.plugin?.name !== currentName) {
    throw new Error("release subject pluginVersion does not match listing.plugin.version");
  }
  if (!valid(listing.plugin?.version)) throw new Error("listing.plugin.version is invalid");
  if (previousRelease && !previousSubject) {
    throw new Error(`Previous release ${previousRelease.tag_name} is missing release-subject.json`);
  }
  const previousProfiles = previousSubject
    ? [
        previousSubject.openaiProfile ?? {
          pluginId: listing.canonicalPluginName ?? listing.plugin.name,
          version: previousSubject.pluginVersion,
        },
        ...(previousSubject.openaiSkillsOnlyProfile
          ? [previousSubject.openaiSkillsOnlyProfile]
          : []),
      ]
    : [];
  const previousVersion =
    previousProfiles.find((profile) => profile.pluginId === currentName)?.version ?? null;
  if (previousVersion && !valid(previousVersion)) {
    throw new Error(`Previous release ${previousRelease.tag_name} has an invalid pluginVersion`);
  }
  if (previousVersion && compareReleaseVersions(currentVersion, previousVersion) < 0) {
    throw new Error(`Plugin version decreased from ${previousVersion} to ${currentVersion}`);
  }
  const marker = openAiIssueMarker(listing.plugin.name, currentVersion);
  const matches = matchingOpenAiReleaseIssues(issues, marker);
  if (matches.length > 1) throw new Error(`Multiple trusted handoffs use ${marker}`);
  const existing = matches[0] ?? null;
  const pluginVersionChanged =
    compareReleaseVersions(currentVersion, previousVersion ?? undefined) !== 0;
  if (!pluginVersionChanged) {
    return {
      status: "noop",
      reason: "plugin_version_unchanged",
      pluginVersionChanged: false,
      marker,
      ...(existing ? { issue: openAiReleaseIssueReference(existing) } : {}),
    };
  }
  if (existing) {
    return {
      status: "noop",
      reason: "issue_already_exists",
      pluginVersionChanged: true,
      marker,
      issue: openAiReleaseIssueReference(existing),
    };
  }
  const assetName = selectedArchive?.name ?? "openai.zip";
  const openAi = releaseAsset(release, assetName);
  if (typeof openAi.browser_download_url !== "string" || !openAi.browser_download_url) {
    throw new Error(`published ${assetName} is missing a direct browser download URL`);
  }
  const openAiSha256 = selectedArchive?.sha256;
  if (!SHA256_PATTERN.test(openAiSha256 ?? "")) {
    throw new Error(`release subject is missing a valid ${assetName} SHA-256`);
  }
  if (openAi.digest && openAi.digest !== `sha256:${openAiSha256}`) {
    throw new Error(`published ${assetName} digest does not match release-subject.json`);
  }
  const releaseUrl = release.html_url ?? `https://github.com/${repository}/releases/tag/${tag}`;
  return {
    status: "create",
    reason: handoffReason(focus, previousVersion),
    pluginVersionChanged: true,
    marker,
    title:
      subject.schemaVersion >= 2 ? `${ISSUE_TITLE}: ${listing.plugin.displayName}` : ISSUE_TITLE,
    body: renderHandoffBody(focus, listing, {
      repository,
      tag,
      releaseSha,
      releaseUrl,
      openaiAssetUrl: openAi.browser_download_url,
      openaiAssetName: assetName,
      openaiSha256: openAiSha256,
    }),
    pluginVersion: currentVersion,
    releaseUrl,
    assetUrl: openAi.browser_download_url,
  };
}

function optionalHandoffListing(releaseSha, product) {
  const descriptor = readJsonAtCommit(releaseSha, product.descriptor);
  const { name, version, displayName } = descriptor;
  return {
    plugin: { name, version, displayName },
    publisher: { legalName: descriptor[product.publisherField] },
  };
}

function readHandoffListing(options, releases) {
  if (Object.hasOwn(optionalProducts, options.profileId)) {
    return {
      listing: optionalHandoffListing(options.releaseSha, optionalProducts[options.profileId]),
    };
  }
  const listingPath = pluginArtifactPaths(process.cwd()).listing;
  const releaseSource = readJsonAtCommit(options.releaseSha, PLUGIN_SOURCE_PATH);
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
      return validateCurrentSubject(subjectFromRelease(options.repository, historicalRelease), {
        releaseSha: historicalSha,
        releaseVersion: historicalRelease.tag_name.slice(1),
      });
    },
  });
  return { listing, ...previous };
}

function readCurrentContext(options) {
  const tagCommit = readTagCommit(options.repository, options.tag);
  if (tagCommit !== options.releaseSha) {
    throw new Error(`release tag ${options.tag} does not point to ${options.releaseSha}`);
  }
  const releasesPages = ghJson([
    "--paginate",
    "--slurp",
    `repos/${options.repository}/releases?per_page=100`,
  ]);
  const releases = releasesPages.flatMap((page) => (Array.isArray(page) ? page : []));
  const matching = releases.filter((release) => release?.tag_name === options.tag);
  if (matching.length !== 1)
    throw new Error(`Expected exactly one published release for ${options.tag}`);
  const release = matching[0];
  if (release.draft === true || release.prerelease === true) {
    throw new Error(`Release ${options.tag} is not a stable published release`);
  }
  const subject = validateCurrentSubject(
    options.subjectFile
      ? readJsonFile(options.subjectFile)
      : subjectFromRelease(options.repository, release),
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
}

function appendGithubOutput(filePath, result) {
  if (!filePath) return;
  fs.appendFileSync(
    path.resolve(filePath),
    [
      `status=${result.status}`,
      `reason=${result.reason}`,
      `plugin_version_changed=${result.pluginVersionChanged === true ? "true" : "false"}`,
      `marker=${result.marker}`,
      `issue_url=${result.issue?.url ?? ""}`,
      `issue_state=${result.issue?.state ?? ""}`,
    ].join("\n") + "\n",
  );
}

export function runCli(argv = process.argv.slice(2)) {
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
}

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
export { FIRST_AUTOMATED_RELEASE_VERSION };
