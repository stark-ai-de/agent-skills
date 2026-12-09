export const isReleaseEvidenceString = (value) =>
  Object(value) !== value && String(value) === value;

export const RELEASE_PLEASE_LIFECYCLE_LABELS = Object.freeze([
  "autorelease: pending",
  "autorelease: tagged",
]);

export const missingReleasePleaseLifecycleLabels = function missingReleasePleaseLifecycleLabels(
  labels,
) {
  const observed = new Set(Array.isArray(labels) ? labels.map((label) => label?.name) : []);

  return RELEASE_PLEASE_LIFECYCLE_LABELS.filter((name) => !observed.has(name));
};

const COMMIT_SHA = /^[0-9a-f]{40}$/u;

const runSha = function runSha(run) {
  return run?.head_sha ?? run?.headSha;
};

const runBranch = function runBranch(run) {
  return run?.head_branch ?? run?.headBranch;
};

const findSuccessfulRun = function findSuccessfulRun(runs, sha, branch, event) {
  return (
    runs.find(
      (run) =>
        runSha(run) === sha &&
        runBranch(run) === branch &&
        run.event === event &&
        run.status === "completed" &&
        run.conclusion === "success" &&
        Number.isSafeInteger(run.databaseId ?? run.id),
    ) ?? null
  );
};

export const successfulMainValidateRun = function successfulMainValidateRun(runs, releaseSha) {
  return !COMMIT_SHA.test(releaseSha ?? "") || !Array.isArray(runs)
    ? null
    : findSuccessfulRun(runs, releaseSha, "main", "push");
};

export const successfulPullRequestValidateRun = function successfulPullRequestValidateRun(
  runs,
  headSha,
  headBranch,
) {
  if (
    !COMMIT_SHA.test(headSha ?? "") ||
    !isReleaseEvidenceString(headBranch) ||
    !Array.isArray(runs)
  ) {
    return null;
  }

  return findSuccessfulRun(runs, headSha, headBranch, "pull_request");
};
