export const GENERATED_RELEASE_FILES = Object.freeze([
  ".release-please-manifest.json",
  "CHANGELOG.md",
  "package.json",
]);

const RELEASE_TITLE_PATTERN = /^chore\(release\): release \d+\.\d+\.\d+$/u;
const matchesReleaseTitle = (title) => RELEASE_TITLE_PATTERN.test(title?.trim() ?? "");
const MERGE_TITLE_PATTERN = /^chore\(release\): release \d+\.\d+\.\d+(?: \(#\d+\))?$/u;

export const isGeneratedReleaseMerge = function isGeneratedReleaseMerge({
  changedFiles,
  associatedTitles = [],
  commitTitle = "",
}) {
  const normalizedFiles = [...changedFiles].toSorted();

  if (JSON.stringify(normalizedFiles) !== JSON.stringify([...GENERATED_RELEASE_FILES])) {
    return false;
  }

  return (
    associatedTitles.some(matchesReleaseTitle) ||
    MERGE_TITLE_PATTERN.test(commitTitle.trim())
  );
};

export const generatedReleasePullRequest = function generatedReleasePullRequest(
  pullRequest,
  requireMerged = false,
) {
  const { merged_at: mergedAt, base, title } = pullRequest ?? {};

  return Boolean(
    (!requireMerged || mergedAt) &&
    base?.ref === "main" &&
    matchesReleaseTitle(title),
  );
};

export const generatedReleasePullRequests = function generatedReleasePullRequests(pullRequests) {
  if (!Array.isArray(pullRequests)) {
    return [];
  }

  return pullRequests.filter((pullRequest) => generatedReleasePullRequest(pullRequest, true));
};

export const generatedReleasePullRequestForCommit = function generatedReleasePullRequestForCommit(
  pullRequests,
  commit,
) {
  if (!/^[0-9a-f]{40}$/u.test(commit)) {
    return null;
  }

  const matches = generatedReleasePullRequests(pullRequests).filter(
    (pullRequest) => pullRequest?.merge_commit_sha === commit,
  );

  return matches.length === 1 ? matches[0] : null;
};
