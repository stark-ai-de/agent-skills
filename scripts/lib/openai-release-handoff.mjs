import { asString } from "./openai-directory-skill-records.mjs";

const TRUSTED_ISSUE_AUTHORS = new Set(["servrox"]);

export const trustedOpenAiReleaseIssue = function trustedOpenAiReleaseIssue(issue) {
  const user = issue?.user;

  if (user?.type === "Bot") {
    return true;
  }

  const login = user?.login;

  return (
    user?.type === "User" &&
    asString(login) !== undefined &&
    TRUSTED_ISSUE_AUTHORS.has(login.toLowerCase())
  );
};

export const openAiReleaseIssueMatches = function openAiReleaseIssueMatches(issue, marker) {
  return Boolean(
    !issue?.pull_request &&
    trustedOpenAiReleaseIssue(issue) &&
    asString(issue?.body) !== undefined &&
    issue.body.split(/\r?\n/u, 1)[0] === marker,
  );
};

export const matchingOpenAiReleaseIssues = function matchingOpenAiReleaseIssues(issues, marker) {
  return (Array.isArray(issues) ? issues : []).filter((issue) =>
    openAiReleaseIssueMatches(issue, marker),
  );
};

export const openAiReleaseIssueReference = function openAiReleaseIssueReference(issue) {
  return issue
    ? {
        number: issue.number ?? null,
        url: issue.html_url ?? null,
        state: issue.state ?? null,
      }
    : null;
};

const selectActiveRoute = function selectActiveRoute(evidence, routes) {
  if (!routes.includes(evidence.activeRoute)) {
    throw new Error("Unknown active OpenAI release route");
  }

  if (["in-review", "published", "repair-required"].includes(evidence.activeStatus)) {
    return {
      route: evidence.activeRoute,
      status: evidence.activeStatus,
      reason: "Preserve the active route; review, publication and repair do not trigger fallback.",
    };
  }

  if (evidence.activeStatus !== "route-unavailable") {
    return {
      route: evidence.activeRoute,
      status: "verify",
      reason: "Confirm the active route outcome before selecting another.",
    };
  }

  if (evidence.activeRoute === "D") {
    return {
      route: "D",
      status: "bridge-only",
      reason: "Direct installation does not establish public OpenAI publication.",
    };
  }

  if (evidence.unavailabilityKind !== "route-specific") {
    return {
      route: evidence.activeRoute,
      status: "repair-required",
      reason: "Only route-specific eligibility or transport restrictions permit fallback.",
    };
  }

  const rejected = new Set(routes.slice(0, routes.indexOf(evidence.activeRoute) + 1));

  const next = {
    ...evidence,
    activeRoute: undefined,
    ...Object.fromEntries(
      [
        ["A0", "skillsOnlyUpdate"],
        ["A1", "existingMigration"],
        ["B", "newRemote"],
        ["C", "desktopPartner"],
      ].map(([route, field]) => [field, rejected.has(route) ? "unavailable" : evidence[field]]),
    ),
  };

  return selectOpenAiReleaseRoute(next);
};

/** Pure route decision: private evidence is supplied by the maintainer, never fetched or published. */
export const selectOpenAiReleaseRoute = function selectOpenAiReleaseRoute(evidence = {}) {
  const routes = ["A0", "A1", "B", "C", "D"];

  if (evidence.activeRoute) {
    return selectActiveRoute(evidence, routes);
  }

  if (evidence.skillsOnlyUpdate === "confirmed") {
    return {
      route: "A0",
      status: "prepare",
      reason: "Use the permitted existing skills-only update; no MCP is required.",
    };
  }

  if (evidence.skillsOnlyUpdate !== "unavailable") {
    return {
      route: "A0",
      status: "verify",
      reason: "Check the existing update path once; a clearly attributed rejection counts.",
    };
  }

  if (evidence.existingMigration === "confirmed") {
    return {
      route: "A1",
      status: "prepare",
      reason: "Preserve the existing identity with confirmed MCP migration permission.",
    };
  }

  if (evidence.newRemote !== "unavailable") {
    return {
      route: "B",
      status: "prepare",
      reason:
        "The documented migration restriction permits a new remote-MCP candidate without waiting for support.",
    };
  }

  return evidence.desktopPartner === "confirmed"
    ? {
        route: "C",
        status: "prepare",
        reason: "Use the confirmed partner stdio route with the same validator.",
      }
    : {
        route: "D",
        status: "bridge-only",
        reason:
          "No confirmed public route remains; use the existing portable distribution as a bridge.",
      };
};
