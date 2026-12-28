import {
  checkRecoveryOrigin,
  checkImmutableFiles,
  checkTargetAbsence,
} from "./release-recovery-evidence.mjs";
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

const MACOS_RECOVERY_PATHS = [
  ".github/workflows/validate.yml",
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.guide.md",
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.long.md",
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.short.md",
  "docs/adrs/0092-run-macos-release-validation-on-demand.guide.md",
  "docs/adrs/0092-run-macos-release-validation-on-demand.long.md",
  "docs/adrs/0092-run-macos-release-validation-on-demand.short.md",
  "docs/adrs/0093-recover-v0420-after-macos-runner-cancellation.guide.md",
  "docs/adrs/0093-recover-v0420-after-macos-runner-cancellation.long.md",
  "docs/adrs/0093-recover-v0420-after-macos-runner-cancellation.short.md",
  "scripts/lib/archive-identity.mjs",
  "scripts/lib/release-recovery-evidence.mjs",
  "scripts/release/compare-archive-identity.mjs",
  "scripts/release/v0420-recovery-validation.mjs",
  "scripts/validation/test-mcp-projections.mjs",
  "scripts/validation/test-v0420-recovery.mjs",
];

export const PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS = Object.freeze([
  ".release-please-manifest.json",
  "CHANGELOG.md",
  "package.json",
  "plugins/stark-ai-developer.source.json",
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

const checkRecoveryFiles = (files, allowed, errors) => {
  if (files.length < 1 || files.length > allowed.size) {
    errors.push("recovery file response is missing or exceeds the reviewed bound");

    return;
  }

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
  macosRecovery,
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

  const allowed = new Set([
    ...PRE_PUBLICATION_RECOVERY_PATHS,
    ...(macosRecovery ? MACOS_RECOVERY_PATHS : []),
  ]);

  checkRecoveryFiles(files, allowed, errors);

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
  macosRecovery,
  releasePullRequest,
  releasePullRequestFiles,
  releasePullRequestValidateRuns,
  immutableFiles,
  immutablePaths = PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS,
  releaseExists,
  tagExists,
} = {}) {
  const errors = [];
  checkRecoveryBranch(
    { branch, candidateSha, allowContainedCandidate, candidateContainmentComparison },
    errors,
  );

  errors.push(
    ...releaseRecoveryComparisonErrors({
      releaseOriginSha,
      candidateSha,
      comparison,
      macosRecovery,
    }),
  );

  if (!macosRecovery && !successfulMainValidateRun(validateRuns, releaseOriginSha)) {
    errors.push("release origin has no successful hosted Validate push run on main");
  }

  checkRecoveryOrigin(
    {
      releaseOriginSha,
      releasePullRequest,
      releasePullRequestFiles,
      releasePullRequestValidateRuns,
      macosRecovery,
    },
    errors,
  );
  checkImmutableFiles(immutableFiles, immutablePaths, errors);

  checkTargetAbsence({ releaseExists, tagExists }, errors);

  return [...new Set(errors)];
};
