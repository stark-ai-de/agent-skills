const matchesAuthor = (commit, expected) => {
  const { sha, author, commit: details } = commit ?? {};
  const identity = details?.author ?? {};
  const actual = [sha, author?.login, identity.name, identity.email, details?.message?.trim()];

  return actual.every((value, index) => value === expected[index]);
};

const hasGitHubSignature = (commit) => {
  const { committer: actor, commit: details } = commit ?? {};
  const committer = details?.committer ?? {};
  const verification = details?.verification ?? {};

  const actual = [
    actor?.login,
    committer.name,
    committer.email,
    verification.verified,
    verification.reason,
  ];

  const expected = ["web-flow", "GitHub", "noreply@github.com", true, "valid"];

  return actual.every((value, index) => value === expected[index]);
};

const expectedAuthor = (pullRequest, botLogin, botAccountId) => {
  const expectedEmail =
    botAccountId && botLogin ? `${botAccountId}+${botLogin}@users.noreply.github.com` : null;

  return [pullRequest?.head?.sha, botLogin, botLogin, expectedEmail, pullRequest?.title?.trim()];
};

export const checkReleaseCommit = (commit, pullRequest, { botLogin, botAccountId }, errors) => {
  const parents = commit?.parents;

  if (!matchesAuthor(commit, expectedAuthor(pullRequest, botLogin, botAccountId))) {
    errors.push("release PR head commit is not authored by the configured App bot");
  }

  if (!hasGitHubSignature(commit)) {
    errors.push("release PR head commit lacks the expected GitHub signature");
  }

  if (![Array.isArray(parents), parents?.length === 1].every(Boolean)) {
    errors.push("release PR head commit must have exactly one base parent");
  }
};
