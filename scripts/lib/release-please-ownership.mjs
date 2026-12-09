import { checkReleaseCommit } from "./release-please-commit.mjs";

const appSlugFromBotActor = function appSlugFromBotActor(pullRequest) {
  const match = /^https:\/\/github\.com\/apps\/(?<slug>[A-Za-z0-9-]+)$/u.exec(
    pullRequest?.user?.html_url ?? "",
  );

  return match?.[1] ?? null;
};

const appIdFromBotActor = function appIdFromBotActor(pullRequest) {
  // GitHub's canonical App-bot actor payload currently encodes the numeric integration ID here.
  // Accept only that exact shape so provider drift blocks instead of weakening provenance.
  const match = /^https:\/\/avatars\.githubusercontent\.com\/in\/(?<id>\d+)(?:\?v=\d+)?$/u.exec(
    pullRequest?.user?.avatar_url ?? "",
  );

  return match?.[1] ?? null;
};

const botAccountIdFromActor = function botAccountIdFromActor(pullRequest) {
  const accountId = pullRequest?.user?.id;

  return Number.isSafeInteger(accountId) && accountId > 0 ? String(accountId) : null;
};

const checkActor = (pullRequest, expectedAppId, { appSlug, botLogin, botAccountId }, errors) => {
  const appId = String(expectedAppId);
  const user = pullRequest?.user ?? {};

  if (!/^\d+$/u.test(appId) || appIdFromBotActor(pullRequest) !== appId) {
    errors.push("configured GitHub App identity does not match the release PR actor");
  }

  const actorMatches = [
    botLogin,
    botAccountId,
    user.type === "Bot",
    user.login === botLogin,
    user.html_url === `https://github.com/apps/${appSlug}`,
  ].every(Boolean);

  if (!actorMatches) {
    errors.push("release PR was not opened by the configured App bot");
  }
};

const checkHead = (pullRequest, repository, errors) => {
  const head = pullRequest?.head ?? {};

  if (
    head.repo?.full_name !== repository ||
    !/^release-please--branches--main--components--[A-Za-z0-9_.-]+$/u.test(head.ref)
  ) {
    errors.push("release PR head is not the repository-local Release Please branch");
  }
};

export const releasePleasePullRequestOwnershipErrors =
  function releasePleasePullRequestOwnershipErrors({
    pullRequest,
    commits,
    repository,
    expectedAppId,
  }) {
    const errors = [];
    const appSlug = appSlugFromBotActor(pullRequest);
    const botAccountId = botAccountIdFromActor(pullRequest);
    const botLogin = appSlug ? `${appSlug}[bot]` : null;

    checkActor(pullRequest, expectedAppId, { appSlug, botLogin, botAccountId }, errors);
    checkHead(pullRequest, repository, errors);

    if (!Array.isArray(commits) || commits.length !== 1) {
      errors.push("release PR must contain exactly one Release Please commit");

      return errors;
    }

    checkReleaseCommit(commits[0], pullRequest, { botLogin, botAccountId }, errors);

    return errors;
  };
