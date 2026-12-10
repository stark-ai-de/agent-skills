import assert from "node:assert/strict";
import {
  applyOpenAiReleasePlan,
  buildOpenAiReleasePlan,
} from "../release/reconcile-openai-plugin-issue.mjs";
import { releaseIssueFixtures } from "./openai-release-issue-fixtures.mjs";

const { listing, releaseSha, subject, release, previousRelease, previousSubject } =
  releaseIssueFixtures;

const simulatedIssue = (number, body) => ({
  number,
  state: "open",
  user: { type: "User", login: "servrox" },
  author_association: "MEMBER",
  body,
  html_url: `https://github.com/example/example/issues/${number}`,
});

const simulatedGitHubTransport = function simulatedGitHubTransport({
  issuePages = [[]],
  runPages = [{ workflow_runs: [] }],
} = {}) {
  const pages = issuePages.map((page) => page.map((issue) => ({ ...issue })));
  const requestedEndpoints = [];
  let postCount = 0;
  let loseNextPostResponse = false;

  const postIssue = (args) => {
    postCount += 1;
    const body = args.find((value) => value.startsWith("body="))?.slice(5) ?? "";

    const issue = simulatedIssue(100 + postCount, body);

    pages.at(-1).push(issue);

    if (loseNextPostResponse) {
      loseNextPostResponse = false;
      throw new Error("simulated lost POST response");
    }

    return issue;
  };

  return {
    jsonRequest(args) {
      const endpoint = args.find((value) => String(value) === value && value.startsWith("repos/"));

      requestedEndpoints.push(endpoint);

      if (endpoint?.includes("/issues?state=all")) {
        return pages;
      }

      if (endpoint?.includes("/actions/workflows/publish-release.yml/runs?")) {
        return runPages;
      }

      if (endpoint?.endsWith("/issues") && args.includes("POST")) {
        return postIssue(args);
      }

      throw new Error(`Unexpected simulated GitHub request: ${args.join(" ")}`);
    },
    loseNextPostResponse() {
      loseNextPostResponse = true;
    },
    get postCount() {
      return postCount;
    },
    get requestedEndpoints() {
      return requestedEndpoints;
    },
  };
};

const transportContext = {
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues: [],
};

const { marker } = buildOpenAiReleasePlan(transportContext);

const paginatedTransport = simulatedGitHubTransport({
  issuePages: [
    [{ number: 8, state: "open", body: "unrelated" }],
    [
      {
        number: 9,
        state: "closed",
        user: { type: "Bot" },
        author_association: "NONE",
        body: `${marker}\n\nmanual completion retained`,
        html_url: "https://github.com/example/example/issues/9",
      },
    ],
  ],
});

const paginatedRetry = applyOpenAiReleasePlan(transportContext, {
  jsonRequest: paginatedTransport.jsonRequest,
});

assert.equal(paginatedRetry.reason, "issue_already_exists");

assert.equal(paginatedRetry.issue.state, "closed");

assert.equal(paginatedTransport.postCount, 0);

const successfulTransport = simulatedGitHubTransport();

const applied = applyOpenAiReleasePlan(transportContext, {
  jsonRequest: successfulTransport.jsonRequest,
});

assert.equal(applied.status, "created");

assert.equal(successfulTransport.postCount, 1);

assert.ok(
  successfulTransport.requestedEndpoints.includes(
    "repos/example/example/actions/workflows/publish-release.yml/runs?per_page=100",
  ),
  "concurrency checks must query only Publish Release runs",
);

const repeatedApply = applyOpenAiReleasePlan(transportContext, {
  jsonRequest: successfulTransport.jsonRequest,
});

assert.equal(repeatedApply.reason, "issue_already_exists");

assert.equal(successfulTransport.postCount, 1);

const lostResponseTransport = simulatedGitHubTransport();

lostResponseTransport.loseNextPostResponse();

assert.throws(
  () =>
    applyOpenAiReleasePlan(transportContext, {
      jsonRequest: lostResponseTransport.jsonRequest,
    }),
  /simulated lost POST response/u,
);

const recoveredAfterLostResponse = applyOpenAiReleasePlan(transportContext, {
  jsonRequest: lostResponseTransport.jsonRequest,
});

assert.equal(recoveredAfterLostResponse.reason, "issue_already_exists");

assert.equal(lostResponseTransport.postCount, 1);

const concurrentTransport = simulatedGitHubTransport({
  runPages: [{ workflow_runs: [{ id: 501, status: "in_progress" }] }],
});

assert.throws(
  () =>
    applyOpenAiReleasePlan(transportContext, {
      jsonRequest: concurrentTransport.jsonRequest,
      currentRunId: "500",
    }),
  /Another publication or release retry is active/u,
);

assert.equal(concurrentTransport.postCount, 0);
