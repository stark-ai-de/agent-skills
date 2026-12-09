import { matchingOpenAiReleaseIssues } from "./openai-release-handoff.mjs";
import { isMultiProfileReleaseTag } from "./release-assets.mjs";

const ISSUE_MARKER_PATTERN =
  /^<!-- openai-plugin-release:(?<pluginId>[A-Za-z0-9_.-]+)@(?<version>[0-9]+\.[0-9]+\.[0-9]+) -->$/u;

const publishedProfile = (observation, profileId) => {
  const subject = observation?.subject ?? {};

  const profile =
    profileId === "existing-skills-only" ? subject.openaiSkillsOnlyProfile : subject.openaiProfile;

  const expectedVersion = profile?.version ?? subject.pluginVersion;

  return { profile, expectedVersion };
};

const checkMarker = ({ handoff, marker, observation, expected }, failure) => {
  if (
    isMultiProfileReleaseTag(expected.tag) &&
    !["existing-skills-only", "new-remote"].includes(handoff.profileId)
  ) {
    return failure(
      "openai_handoff_invalid",
      "a multi-profile release requires an explicit handoff profile",
    );
  }

  const { profile, expectedVersion } = publishedProfile(observation, handoff.profileId);

  if (marker.version !== expectedVersion || (profile && marker.pluginId !== profile.pluginId)) {
    return failure(
      "openai_handoff_invalid",
      "the OpenAI handoff marker does not match the published plugin version",
    );
  }

  if (![true, false].includes(handoff.pluginVersionChanged)) {
    return failure("openai_handoff_invalid", "the OpenAI handoff plugin-version result is missing");
  }

  return null;
};

const checkSemantics = (handoff, issue, failure) => {
  if (handoff.pluginVersionChanged === false) {
    return handoff.status === "noop" && handoff.reason === "plugin_version_unchanged"
      ? null
      : failure(
          "openai_handoff_semantics_mismatch",
          "an unchanged plugin must report noop/plugin_version_unchanged",
        );
  }

  const reused = handoff.status === "noop" && handoff.reason === "issue_already_exists";

  const created =
    handoff.status === "created" &&
    ["plugin_version_changed", "first_automated_plugin_release"].includes(handoff.reason);

  return [issue, reused || created].every(Boolean)
    ? null
    : failure(
        "openai_handoff_semantics_mismatch",
        "a changed plugin must create or reuse exactly one trusted handoff issue",
      );
};

const matchesIssueReference = (handoff, url, state) =>
  (handoff.issueUrl || null) === url && (handoff.issueState || null) === state;

const issueResult = (handoff, issue, issueUrl, issueState) => ({
  status: "success",
  handoffReason: handoff.reason,
  pluginVersionChanged: handoff.pluginVersionChanged,
  issue: issue ? { number: issue.number ?? null, url: issueUrl, state: issueState } : null,
});

const issueReference = (issue) => ({
  url: issue?.html_url ?? null,
  state: issue?.state ?? null,
});

const checkIssue = (issues, handoff, failure) => {
  const matches = matchingOpenAiReleaseIssues(issues, handoff.marker);

  if (matches.length > 1) {
    return failure(
      "openai_handoff_duplicate",
      `multiple trusted OpenAI handoff issues use ${handoff.marker}`,
    );
  }

  const issue = matches[0] ?? null;
  const { url: issueUrl, state: issueState } = issueReference(issue);

  const semanticsError = checkSemantics(handoff, issue, failure);

  if (semanticsError) {
    return semanticsError;
  }

  if (!matchesIssueReference(handoff, issueUrl, issueState)) {
    return failure(
      "openai_handoff_reference_mismatch",
      "the handoff outputs do not match the observed issue reference",
    );
  }

  return issueResult(handoff, issue, issueUrl, issueState);
};

export const validateHandoff = function validateHandoff(observation, expected, failure) {
  const handoff = expected?.handoff;
  const markerMatch = ISSUE_MARKER_PATTERN.exec(handoff?.marker ?? "");

  if (!handoff || !markerMatch) {
    return failure("openai_handoff_invalid", "the OpenAI handoff marker is invalid");
  }

  const invalid = checkMarker(
    { handoff, marker: markerMatch.groups, observation, expected },
    failure,
  );

  if (invalid) {
    return invalid;
  }

  return checkIssue(observation?.issues, handoff, failure);
};
