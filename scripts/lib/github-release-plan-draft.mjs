import { RELEASE_ASSET_NAMES, releaseAssetNamesForTag } from "./release-assets.mjs";
import { assetState, blocked } from "./github-release-plan-state.mjs";

const validAssetNames = (names, tag) =>
  Array.isArray(names) &&
  names.every((name) => RELEASE_ASSET_NAMES.includes(name)) &&
  JSON.stringify(names.toSorted()) === JSON.stringify(releaseAssetNamesForTag(tag).toSorted());

const unexpectedAssets = (release) => {
  if (!release) {
    return null;
  }

  const { unexpectedAssetNames: names } = release;

  if (!Array.isArray(names)) {
    return "unknown";
  }

  return names.length > 0 ? names.join(",") : null;
};

const collectMissingAssets = (requiredAssetNames, release, releasePublished) => {
  const missingAssets = [];

  for (const name of requiredAssetNames) {
    const status = assetState(release, name);

    if (status === "conflict") {
      return { error: blocked(`release_asset_conflict:${name}`, releasePublished) };
    }

    if (status === "missing") {
      missingAssets.push(name);
    } else if (status !== "exact") {
      return { error: blocked(`unknown_release_asset_state:${name}`, releasePublished) };
    }
  }

  return { missingAssets };
};

export const checkRequiredAssets = ({ tag, requiredAssetNames, release, releasePublished }) => {
  if (!validAssetNames(requiredAssetNames, tag)) {
    return { error: blocked("invalid_required_release_assets", releasePublished) };
  }

  const unexpected = unexpectedAssets(release);

  if (unexpected !== null) {
    return { error: blocked(`unexpected_release_assets:${unexpected}`, releasePublished) };
  }

  return collectMissingAssets(requiredAssetNames, release, releasePublished);
};

const planReason = ({ release, tagCommit, metadataState }) => {
  if (release) {
    return metadataState === "conflict" ? "repair_draft_release_metadata" : "resume_draft_release";
  }

  return tagCommit ? "create_draft_for_existing_tag" : "create_release";
};

export const planDraftRelease = ({
  release,
  tagCommit,
  metadataState,
  missingAssets,
  attestationStatus,
}) => {
  if (release?.immutable === true) {
    return blocked("draft_release_reported_immutable");
  }

  const operations = [];

  if (!tagCommit) {
    operations.push({ type: "create_tag" });
  }

  if (!release) {
    operations.push({ type: "create_draft" });
  } else if (metadataState === "conflict") {
    operations.push({ type: "update_draft_metadata" });
  }

  for (const name of missingAssets) {
    operations.push({ type: "upload_asset", name });
  }

  operations.push({ type: "publish_draft" });

  return {
    status: "planned",
    reason: planReason({ release, tagCommit, metadataState }),
    operations,
    requiresAttestation: attestationStatus !== "valid",
    attestationVerificationRequired: true,
    releasePublished: false,
  };
};
