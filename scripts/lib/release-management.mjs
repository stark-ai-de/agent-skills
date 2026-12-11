import { checkRecoveryOrigin, checkImmutableFiles } from "./release-recovery-evidence.mjs";
import { mainCandidateContainmentErrors } from "./release-approval.mjs";
import { isReleaseEvidenceString, successfulMainValidateRun } from "./release-validation-runs.mjs";

export const PRE_PUBLICATION_RECOVERY_MAX_COMMITS = 4;

export const PRE_PUBLICATION_RECOVERY_PATHS = Object.freeze([
  ".github/workflows/publish-release.yml",
  "docs/adrs.md",
  "docs/adrs/0051-preserve-release-candidates-through-verified-main-history.guide.md",
  "docs/adrs/0051-preserve-release-candidates-through-verified-main-history.long.md",
  "docs/adrs/0051-preserve-release-candidates-through-verified-main-history.short.md",
  "docs/adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.guide.md",
  "docs/adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.long.md",
  "docs/adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.short.md",
  "docs/adrs/0062-admit-release-reconciler-repairs-to-unpublished-recovery.guide.md",
  "docs/adrs/0062-admit-release-reconciler-repairs-to-unpublished-recovery.long.md",
  "docs/adrs/0062-admit-release-reconciler-repairs-to-unpublished-recovery.short.md",
  "docs/publishing.md",
  "incubator/skills/repo-maintenance/release-manager/SKILL.md",
  "scripts/lib/release-management.mjs",
  "scripts/release/manage-release.mjs",
  "scripts/release/reconcile-github-release.mjs",
  "scripts/release/verify-prepublication-release-recovery.mjs",
  "scripts/release/verify-release-recovery-subjects.mjs",
  "scripts/validation/adrs/decision-lock.tsv",
  "scripts/validation/test-release-management.mjs",
  "scripts/validation/test-release-reconciler.mjs",
]);

export const PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS = Object.freeze([
  ".release-please-manifest.json",
  "CHANGELOG.md",
  "package.json",
  "plugins/stark-ai-developer.source.json",
  "plugin-sources/registry.json",
  "plugin-sources/stark-ai-developer/source.json",
]);

const COMMIT_SHA = /^[0-9a-f]{40}$/u;

const GUARDED_CONTROLLER_PATHS = new Set([
  ".github/workflows/publish-release.yml",
  "scripts/release/reconcile-github-release.mjs",
]);

const checkRecoveryFilePolicy = (file, filename, allowed, errors) => {
  if (!allowed.has(filename)) {
    errors.push(`recovery path is not allowed: ${filename}`);
  }

  if (!new Set(["added", "modified"]).has(file?.status) || file?.previous_filename) {
    errors.push(`recovery file status is not allowed: ${filename}`);
  }
};

const checkRecoveryFiles = (files, errors) => {
  if (files.length < 1 || files.length > PRE_PUBLICATION_RECOVERY_PATHS.length) {
    errors.push("recovery file response is missing or exceeds the reviewed bound");

    return;
  }

  const allowed = new Set(PRE_PUBLICATION_RECOVERY_PATHS);
  const observed = new Set();

  for (const file of files) {
    const filename = file?.filename;

    if (!isReleaseEvidenceString(filename) || observed.has(filename)) {
      errors.push("recovery file response contains an invalid or duplicate path");
      continue;
    }

    observed.add(filename);

    checkRecoveryFilePolicy(file, filename, allowed, errors);
  }

  if (![...GUARDED_CONTROLLER_PATHS].some((filename) => observed.has(filename))) {
    errors.push("recovery diff does not change the guarded publication controller");
  }
};

const checkRecoveryRevisions = ({ releaseOriginSha, candidateSha, base, mergeBase }, errors) => {
  if (!COMMIT_SHA.test(releaseOriginSha)) {
    errors.push("release origin SHA is invalid");
  }

  if (!COMMIT_SHA.test(candidateSha)) {
    errors.push("replacement candidate SHA is invalid");
  }

  if (releaseOriginSha === candidateSha) {
    errors.push("replacement candidate must be newer than the release origin");
  }

  if (base?.sha !== releaseOriginSha) {
    errors.push("recovery comparison base is not the release origin");
  }

  if (mergeBase?.sha !== releaseOriginSha) {
    errors.push("recovery merge base is not the release origin");
  }
};

const checkRecoveryDistance = ({ status, behind, ahead, total }, errors) => {
  if (status !== "ahead" || behind !== 0) {
    errors.push("replacement candidate is not a strict descendant of the release origin");
  }

  if (
    !Number.isSafeInteger(ahead) ||
    ahead < 1 ||
    ahead !== total ||
    total > PRE_PUBLICATION_RECOVERY_MAX_COMMITS
  ) {
    errors.push("recovery commit distance is invalid or exceeds the reviewed bound");
  }
};

const checkRecoveryHead = (commits, { total, candidateSha }, errors) => {
  if (commits === null || commits.length !== total || commits.at(-1)?.sha !== candidateSha) {
    errors.push("recovery commit response is incomplete or has the wrong head");
  }
};

export const releaseRecoveryComparisonErrors = function releaseRecoveryComparisonErrors({
  releaseOriginSha,
  candidateSha,
  comparison,
} = {}) {
  const errors = [];

  const {
    commits: observedCommits,
    files: observedFiles,
    base_commit: base,
    merge_base_commit: mergeBase,
    status,
    behind_by: behind,
    ahead_by: ahead,
    total_commits: total,
  } = comparison ?? {};

  const commits = Array.isArray(observedCommits) ? observedCommits : null;
  const files = Array.isArray(observedFiles) ? observedFiles : [];

  checkRecoveryRevisions({ releaseOriginSha, candidateSha, base, mergeBase }, errors);

  checkRecoveryDistance({ status, behind, ahead, total }, errors);
  checkRecoveryHead(commits, { total, candidateSha }, errors);

  checkRecoveryFiles(files, errors);

  return errors;
};

const checkRecoveryBranch = (
  { branch, candidateSha, allowContainedCandidate, candidateContainmentComparison },
  errors,
) => {
  const mainSha = branch?.commit?.sha;

  if (branch?.protected !== true) {
    errors.push("main is not protected");
  }

  if (!COMMIT_SHA.test(mainSha)) {
    errors.push("main SHA is invalid");
  }

  if (allowContainedCandidate) {
    errors.push(
      ...mainCandidateContainmentErrors({
        candidateSha,
        branch,
        comparison: candidateContainmentComparison,
      }),
    );
  } else if (candidateSha !== mainSha) {
    errors.push("replacement candidate is not the exact protected main revision");
  }
};

export const prePublicationRecoveryErrors = function prePublicationRecoveryErrors({
  releaseOriginSha,
  candidateSha,
  branch,
  comparison,
  candidateContainmentComparison,
  allowContainedCandidate = false,
  validateRuns,
  releasePullRequest,
  releasePullRequestFiles,
  releasePullRequestValidateRuns,
  immutableFiles,
  releaseExists,
  tagExists,
} = {}) {
  const errors = [];
  checkRecoveryBranch(
    { branch, candidateSha, allowContainedCandidate, candidateContainmentComparison },
    errors,
  );

  errors.push(...releaseRecoveryComparisonErrors({ releaseOriginSha, candidateSha, comparison }));

  if (!successfulMainValidateRun(validateRuns, releaseOriginSha)) {
    errors.push("release origin has no successful hosted Validate push run on main");
  }

  checkRecoveryOrigin(
    {
      releaseOriginSha,
      releasePullRequest,
      releasePullRequestFiles,
      releasePullRequestValidateRuns,
    },
    errors,
  );
  checkImmutableFiles(immutableFiles, PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS, errors);

  if (releaseExists !== false) {
    errors.push("target-version GitHub Release is not proven absent");
  }

  if (tagExists !== false) {
    errors.push("target tag is not proven absent");
  }

  return [...new Set(errors)];
};
