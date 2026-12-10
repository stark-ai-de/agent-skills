import { blocked, expectedReleaseMetadataIsValid } from "./github-release-plan-state.mjs";

const checkRequest = ({ tag, releaseSha, expectedRelease, observationError, ambiguousRelease }) => {
  if (!/^v\d+\.\d+\.\d+$/u.test(tag ?? "")) {
    return blocked("invalid_release_tag");
  }

  if (!/^[0-9a-f]{40}$/u.test(releaseSha ?? "")) {
    return blocked("invalid_release_sha");
  }

  if (!expectedReleaseMetadataIsValid(tag, expectedRelease)) {
    return blocked("invalid_expected_release_metadata");
  }

  if (observationError) {
    return blocked(`observation_failed:${observationError}`);
  }

  if (ambiguousRelease) {
    return blocked("ambiguous_release_state");
  }

  return null;
};

const checkObservation = ({ release, attestationStatus }) => {
  if (!["valid", "missing", "error"].includes(attestationStatus)) {
    return blocked("unknown_attestation_state", Boolean(release && !release.draft));
  }

  if (release && ![true, false].includes(release.draft)) {
    return blocked("unknown_release_state");
  }

  if (attestationStatus === "error") {
    return blocked("attestation_observation_failed", Boolean(release && !release.draft));
  }

  return null;
};

const checkTag = ({ tag, tagCommit, tagAnnotated, releaseSha, release }) => {
  if (tagCommit && tagCommit !== releaseSha) {
    return blocked("tag_points_to_different_commit");
  }

  if (tagCommit && tagAnnotated !== true) {
    return blocked("release_tag_must_be_annotated");
  }

  if (release?.tagName !== undefined && release.tagName !== tag) {
    return blocked("release_tag_mismatch", !release.draft);
  }

  return null;
};

const checkPublication = ({ release, postReleaseEvidenceDispatched }) => {
  const releasePublished = Boolean(release && !release.draft);

  if (releasePublished && Number.isNaN(Date.parse(release.stateChangedAt ?? ""))) {
    return blocked("unknown_release_state_watermark", true);
  }

  if (![true, false].includes(postReleaseEvidenceDispatched)) {
    return blocked("unknown_post_release_evidence_state", releasePublished);
  }

  return null;
};

export const checkPlanInput = (input) =>
  checkRequest(input) ?? checkObservation(input) ?? checkTag(input) ?? checkPublication(input);

export const checkPlanMetadata = (metadataState, releasePublished) => {
  if (metadataState === "unknown") {
    return blocked("unknown_release_metadata", releasePublished);
  }

  return releasePublished && metadataState !== "exact"
    ? blocked("published_release_metadata_mismatch", true)
    : null;
};
