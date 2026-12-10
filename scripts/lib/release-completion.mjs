import { validateReleaseAssetHashes } from "./release-completion-assets.mjs";
import { releaseStateChangedAt } from "./post-release-evidence.mjs";
import { checkAssetSet, validateProfileSubjects } from "./release-completion-subjects.mjs";
import { validateEvidence } from "./release-completion-evidence.mjs";
import { validateHandoff } from "./release-completion-handoff.mjs";
import { RELEASE_ZIP_ASSET_NAMES, releaseAssetNamesForTag } from "./release-assets.mjs";

export const RELEASE_COMPLETION_ASSETS = Object.freeze([
  ...RELEASE_ZIP_ASSET_NAMES,
  "release-subject.json",
]);

const COMMIT_PATTERN = /^[a-f0-9]{40}$/u;

const failure = function failure(reason, message, details = {}) {
  return { status: "failure", reason, message, ...details };
};

const pending = function pending(reason, message, details = {}) {
  return { status: "pending", reason, message, ...details };
};

const validateExpected = function validateExpected(expected) {
  if (!expected || Object(expected) !== expected) {
    return "release completion expectations are missing";
  }

  const checks = [
    [/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u, expected.repository, "repository"],
    [/^v\d+\.\d+\.\d+$/u, expected.tag, "tag"],
    [COMMIT_PATTERN, expected.releaseSha, "SHA"],
    [/^\d+$/u, expected.releasePullRequest, "pull request"],
  ];

  for (const [pattern, value, label] of checks) {
    if (!pattern.test(String(value ?? ""))) {
      return `release completion ${label} is invalid`;
    }
  }

  return null;
};

const verifyReleaseTag = (release, tag, expected) => {
  if (!release || release.tag_name !== expected.tag) {
    return failure("latest_release_mismatch", `${expected.tag} is not the stable latest release`);
  }

  if (release.draft !== false || release.prerelease !== false) {
    return failure("latest_release_not_stable", `${expected.tag} is draft or prerelease`);
  }

  if (tag.annotated !== true) {
    return failure("release_tag_not_annotated", `${expected.tag} is not an annotated tag`);
  }

  if (tag.commit !== expected.releaseSha) {
    return failure(
      "release_tag_commit_mismatch",
      `${expected.tag} does not resolve to ${expected.releaseSha}`,
    );
  }

  return null;
};

const matchesSubjectIdentity = (subject, expected) => {
  const identity = subject ?? {};
  const revision = identity.sourceRevision ?? {};

  return (
    identity.status === "pass" &&
    revision.commit === expected.releaseSha &&
    revision.state === "clean" &&
    identity.releaseVersion === expected.tag.slice(1)
  );
};

const validateReleaseIdentity = function validateReleaseIdentity(
  { release, tag, subject },
  expected,
) {
  const tagError = verifyReleaseTag(release, tag ?? {}, expected);

  if (tagError) {
    return tagError;
  }

  const required = releaseAssetNamesForTag(expected.tag, subject).toSorted();
  const assetSetError = checkAssetSet(release, expected.tag, required, failure);

  if (assetSetError) {
    return assetSetError;
  }

  if (!matchesSubjectIdentity(subject, expected)) {
    return failure(
      "release_subject_identity_mismatch",
      "release-subject.json does not match the published release identity",
    );
  }

  const profileError = validateProfileSubjects(subject, expected.tag, failure);

  if (profileError) {
    return profileError;
  }

  const hashes = validateReleaseAssetHashes(release, subject, required);

  if ("status" in hashes) {
    return hashes;
  }

  const stateChangedAt = releaseStateChangedAt(release, required);

  if (!stateChangedAt) {
    return failure(
      "release_state_watermark_missing",
      "the release or one of its required assets has no usable mutation timestamp",
    );
  }

  return { status: "success", hashes, stateChangedAt };
};

const validateReleasePullRequest = function validateReleasePullRequest(observation) {
  const pullRequest = observation?.pullRequest;

  const labels = new Set(
    (Array.isArray(pullRequest?.labels) ? pullRequest.labels : [])
      .map((label) => (Object(label) !== label && String(label) === label ? label : label?.name))
      .filter(Boolean),
  );

  if (!labels.has("autorelease: tagged") || labels.has("autorelease: pending")) {
    return failure(
      "release_pull_request_labels_incomplete",
      "the release PR must have autorelease: tagged and no autorelease: pending label",
    );
  }

  return { status: "success", pullRequestUrl: pullRequest?.html_url ?? null };
};

export const evaluateReleaseCompletion = function evaluateReleaseCompletion(observation, expected) {
  const expectedError = validateExpected(expected);

  if (expectedError) {
    return failure("invalid_expectations", expectedError);
  }

  const release = validateReleaseIdentity(observation ?? {}, expected);

  if (release.status !== "success") {
    return release;
  }

  const pullRequest = validateReleasePullRequest(observation);

  if (pullRequest.status !== "success") {
    return pullRequest;
  }

  const handoff = validateHandoff(observation, expected, failure);

  if (handoff.status !== "success") {
    return handoff;
  }

  const evidence = validateEvidence(observation, expected, release.stateChangedAt, {
    pending,
    failure,
  });

  const releaseUrl = observation.release.html_url ?? null;

  if (evidence.status !== "success") {
    return {
      ...evidence,
      releaseUrl,
      hashes: release.hashes,
      handoffReason: handoff.handoffReason,
      issue: handoff.issue,
    };
  }

  return {
    status: "success",
    reason: "release_complete",
    releaseUrl,
    releaseSha: expected.releaseSha,
    tag: expected.tag,
    hashes: release.hashes,
    evidence: evidence.evidence,
    pullRequestUrl: pullRequest.pullRequestUrl,
    handoffReason: handoff.handoffReason,
    pluginVersionChanged: handoff.pluginVersionChanged,
    issue: handoff.issue,
  };
};
