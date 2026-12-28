import { GENERATED_RELEASE_FILES } from "./release-please.mjs";
import {
  isReleaseEvidenceString,
  successfulPullRequestValidateRun,
} from "./release-validation-runs.mjs";

const COMMIT_SHA = /^[0-9a-f]{40}$/u;

const checkOriginIdentity = (releasePullRequest, releaseOriginSha, errors) => {
  const { merge_commit_sha: commit, base, merged_at: merged, head } = releasePullRequest ?? {};

  const identityMatches = [
    commit === releaseOriginSha,
    base?.ref === "main",
    merged,
    COMMIT_SHA.test(head?.sha),
    isReleaseEvidenceString(head?.ref),
  ].every(Boolean);

  if (!identityMatches) {
    errors.push("release origin pull request identity is invalid");
  }
};

const checkOriginFiles = (releasePullRequestFiles, errors) => {
  const originFiles = Array.isArray(releasePullRequestFiles)
    ? releasePullRequestFiles.map((file) => file?.filename).toSorted()
    : null;

  if (
    !originFiles ||
    JSON.stringify(originFiles) !== JSON.stringify([...GENERATED_RELEASE_FILES].toSorted()) ||
    releasePullRequestFiles.some(
      (file) => file?.status !== "modified" || isReleaseEvidenceString(file?.previous_filename),
    )
  ) {
    errors.push("release origin pull request did not change exactly the generated release files");
  }
};

export const checkRecoveryOrigin = (
  {
    releaseOriginSha,
    releasePullRequest,
    releasePullRequestFiles,
    releasePullRequestValidateRuns,
    macosRecovery,
  },
  errors,
) => {
  checkOriginIdentity(releasePullRequest, releaseOriginSha, errors);

  checkOriginFiles(releasePullRequestFiles, errors);

  if (
    !macosRecovery &&
    !successfulPullRequestValidateRun(
      releasePullRequestValidateRuns,
      releasePullRequest?.head?.sha,
      releasePullRequest?.head?.ref,
    )
  ) {
    errors.push("release origin pull request has no successful hosted Validate run");
  }
};

export const checkImmutableFiles = (immutableFiles, paths, errors) => {
  const immutableByPath = new Map(
    Array.isArray(immutableFiles) ? immutableFiles.map((file) => [file?.path, file]) : [],
  );

  for (const immutablePath of paths) {
    const { originBlobSha, candidateBlobSha } = immutableByPath.get(immutablePath) ?? {};

    if (!COMMIT_SHA.test(originBlobSha) || originBlobSha !== candidateBlobSha) {
      errors.push(`immutable release input changed or is unavailable: ${immutablePath}`);
    }
  }
};

export const checkTargetAbsence = ({ releaseExists, tagExists }, errors) => {
  if (releaseExists !== false) {
    errors.push("target-version GitHub Release is not proven absent");
  }

  if (tagExists !== false) {
    errors.push("target tag is not proven absent");
  }
};
