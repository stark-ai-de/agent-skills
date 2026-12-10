import { blocked, latestReleaseMatches } from "./github-release-plan-state.mjs";

const hasTwoArchives = (names) => names.filter((name) => name.endsWith(".zip")).length === 2;

const planSatisfied = ({
  requiredAssetNames,
  release,
  attestationStatus,
  postReleaseEvidenceDispatched,
}) => {
  const metadataOnlyRepairProven =
    hasTwoArchives(requiredAssetNames) &&
    release.metadataAssetAddedAfterPublication === true &&
    release.zipAssetsCreatedBeforePublication === true;

  if (attestationStatus !== "valid" && !metadataOnlyRepairProven) {
    return blocked("published_release_missing_valid_publish_attestation", true);
  }

  return {
    status: "satisfied",
    reason:
      attestationStatus === "valid"
        ? "published_release_matches"
        : "published_json_repair_matches_without_publish_attestation",
    operations: [],
    requiresAttestation: false,
    attestationVerificationRequired: attestationStatus === "valid",
    releasePublished: true,
    postReleaseDispatchRequired: !postReleaseEvidenceDispatched,
  };
};

const provesJsonRepair = ({ missingAssets, requiredAssetNames, release }) =>
  missingAssets.length === 1 &&
  missingAssets[0] === "release-subject.json" &&
  hasTwoArchives(requiredAssetNames) &&
  release.zipAssetsCreatedBeforePublication === true;

const planRepair = ({ release, missingAssets, attestationStatus, requiredAssetNames }) => {
  if (release.immutable !== false) {
    return blocked("published_release_cannot_accept_missing_assets", true);
  }

  if (missingAssets.some((name) => name.endsWith(".zip")) && attestationStatus !== "valid") {
    return blocked("published_release_missing_valid_publish_attestation", true);
  }

  if (
    attestationStatus !== "valid" &&
    !provesJsonRepair({ missingAssets, requiredAssetNames, release })
  ) {
    return blocked("published_release_json_repair_chronology_ambiguous", true);
  }

  return {
    status: "planned",
    reason: "repair_published_release_assets",
    operations: missingAssets.map((name) => ({ type: "upload_asset", name })),
    requiresAttestation: false,
    attestationVerificationRequired: attestationStatus === "valid",
    releasePublished: true,
  };
};

export const planPublishedRelease = (context) => {
  const { tagCommit, release, latestRelease, missingAssets } = context;

  if (!tagCommit) {
    return blocked("published_release_missing_tag", true);
  }

  if (!latestReleaseMatches(release, latestRelease)) {
    return blocked("published_release_is_not_latest", true);
  }

  return missingAssets.length === 0 ? planSatisfied(context) : planRepair(context);
};
