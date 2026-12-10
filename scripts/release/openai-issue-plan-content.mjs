import { renderOpenAiPackageHandoff } from "../lib/openai-worksheet-release.mjs";
import { compareReleaseVersions } from "../lib/release-version-policy.mjs";
import {
  matchingOpenAiReleaseIssues,
  openAiReleaseIssueReference,
} from "../lib/openai-release-handoff.mjs";
import { renderOpenAiSubmissionChecklist } from "../lib/openai-worksheet.mjs";

const SHA256_PATTERN = /^[a-f0-9]{64}$/u;

export const resolveExistingIssuePlan = ({ issues, marker, currentVersion, previousVersion }) => {
  const matches = matchingOpenAiReleaseIssues(issues, marker);

  if (matches.length > 1) {
    throw new Error(`Multiple trusted handoffs use ${marker}`);
  }

  const existing = matches[0] ?? null;

  const pluginVersionChanged =
    compareReleaseVersions(currentVersion, previousVersion ?? undefined) !== 0;

  if (!pluginVersionChanged) {
    const plan = {
      status: "noop",
      reason: "plugin_version_unchanged",
      pluginVersionChanged: false,
      marker,
    };

    if (existing) {
      plan.issue = openAiReleaseIssueReference(existing);
    }

    return plan;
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

  return null;
};

const hasDownloadUrl = (value) =>
  Object(value) !== value && String(value) === value && value.length > 0;

const resolveArchive = (release, selectedArchive, releaseAsset) => {
  const archive = selectedArchive ?? {};
  const assetName = archive.name ?? "openai.zip";
  const openAi = releaseAsset(release, assetName);

  const downloadUrl = openAi.browser_download_url;

  if (!hasDownloadUrl(downloadUrl)) {
    throw new Error(`published ${assetName} is missing a direct browser download URL`);
  }

  const { sha256: openAiSha256 } = archive;

  if (!SHA256_PATTERN.test(openAiSha256 ?? "")) {
    throw new Error(`release subject is missing a valid ${assetName} SHA-256`);
  }

  if (openAi.digest && openAi.digest !== `sha256:${openAiSha256}`) {
    throw new Error(`published ${assetName} digest does not match release-subject.json`);
  }

  return { assetName, openAiSha256, downloadUrl };
};

export const createIssuePlan = ({
  focus,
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
  issueTitle,
}) => {
  const { assetName, openAiSha256, downloadUrl } = resolveArchive(
    release,
    selectedArchive,
    releaseAsset,
  );

  const releaseUrl = release.html_url ?? `https://github.com/${repository}/releases/tag/${tag}`;

  const details = {
    repository,
    tag,
    releaseSha,
    releaseUrl,
    openaiAssetUrl: downloadUrl,
    openaiAssetName: assetName,
    openaiSha256: openAiSha256,
    firstPublicationUrl: `https://github.com/${repository}/blob/${releaseSha}/docs/listing/openai/${listing.canonicalPluginName ?? listing.plugin.name}-first-publication.md#composer-icon-handoff`,
  };

  const body = focus
    ? renderOpenAiPackageHandoff(listing.plugin, details)
    : renderOpenAiSubmissionChecklist(listing, details);

  return {
    status: "create",
    reason: focus ? "selected_plugin_release" : versionChangeReason(previousVersion),
    pluginVersionChanged: true,
    marker,
    title: subject.schemaVersion >= 2 ? `${issueTitle}: ${listing.plugin.displayName}` : issueTitle,
    body,
    pluginVersion: currentVersion,
    releaseUrl,
    assetUrl: downloadUrl,
  };
};

const hasLegalName = (value) =>
  Object(value) !== value && String(value) === value && value.trim().length > 0;

export const assertPublicListing = function assertPublicListing(listing) {
  const publisher = listing?.publisher;

  if (!publisher || Object(publisher) !== publisher || Array.isArray(publisher)) {
    throw new Error("release listing must contain a public publisher object");
  }

  const privateFields = Object.keys(publisher).filter((key) => key !== "legalName");

  if (privateFields.length > 0) {
    throw new Error(
      `release listing contains private publisher fields: ${privateFields.join(", ")}`,
    );
  }

  const { legalName } = publisher;

  if (!hasLegalName(legalName)) {
    throw new Error("release listing publisher.legalName is missing");
  }
};

const versionChangeReason = (previousVersion) =>
  previousVersion ? "plugin_version_changed" : "first_automated_plugin_release";
