import process from "node:process";
import { ghJson } from "./openai-issue-release-inputs.mjs";

export const listAllIssues = function listAllIssues(repository, jsonRequest = ghJson) {
  const pages = jsonRequest([
    "--paginate",
    "--slurp",
    `repos/${repository}/issues?state=all&per_page=100`,
  ]);

  return pages.flatMap((page) => (Array.isArray(page) ? page : []));
};

export const listActivePublicationRuns = function listActivePublicationRuns(
  repository,
  jsonRequest = ghJson,
) {
  const pages = jsonRequest([
    "--paginate",
    "--slurp",
    `repos/${repository}/actions/workflows/publish-release.yml/runs?per_page=100`,
  ]);

  const activeStatuses = new Set(["queued", "in_progress", "waiting", "requested", "pending"]);

  return pages
    .flatMap((page) => (Array.isArray(page?.workflow_runs) ? page.workflow_runs : []))
    .filter((run) => activeStatuses.has(run?.status));
};

export const concurrentPublicationRuns = function concurrentPublicationRuns(
  runs,
  currentRunId = process.env.GITHUB_RUN_ID ?? "",
) {
  return (Array.isArray(runs) ? runs : []).filter(
    (run) => String(run?.id ?? "") !== String(currentRunId) && run?.status !== "completed",
  );
};

export const assertNoConcurrentPublication = function assertNoConcurrentPublication(
  repository,
  jsonRequest = ghJson,
  currentRunId = process.env.GITHUB_RUN_ID ?? "",
) {
  const active = concurrentPublicationRuns(
    listActivePublicationRuns(repository, jsonRequest),
    currentRunId,
  );

  if (active.length > 0) {
    const ids = active.map((run) => String(run.id)).join(", ");
    throw new Error(
      `Another publication or release retry is active (${ids}); retry after it completes`,
    );
  }
};

export const postReleaseIssue = (repository, currentPlan, jsonRequest) => {
  const created = jsonRequest([
    "--method",
    "POST",
    `repos/${repository}/issues`,
    "-f",
    `title=${currentPlan.title}`,
    "-f",
    `body=${currentPlan.body}`,
  ]);

  return {
    ...currentPlan,
    status: "created",
    issue: {
      number: created.number ?? null,
      url: created.html_url ?? null,
      state: created.state ?? "open",
    },
  };
};
