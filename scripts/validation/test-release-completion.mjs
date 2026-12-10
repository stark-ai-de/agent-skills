import assert from "node:assert/strict";

import { evaluateReleaseCompletion } from "../lib/release-completion.mjs";
import {
  ReleaseCompletionError,
  waitForReleaseCompletion,
} from "../lib/release-completion-polling.mjs";
import { createGithubReadTransport } from "../release/release-completion-github.mjs";
import { collectReleaseCompletionObservation } from "../release/release-completion-observation.mjs";
import { renderReleaseCompletionSummary } from "../release/release-completion-summary.mjs";
import { evidence, expected, observation, releaseSha, tag } from "./release-completion-fixture.mjs";

assert.equal(evaluateReleaseCompletion(observation(), expected).status, "success");

for (const [profileId, pluginId, version] of [
  ["new-remote", "stark-ai-developer-tools", "1.0.0"],
  ["existing-remote", "stark-ai-developer", "2.0.0"],
  ["desktop-local", "stark-ai-developer-desktop", "1.0.0"],
]) {
  const fixture = observation();
  fixture.subject.pluginVersion = "1.16.0";
  fixture.subject.openaiProfile = { profile: profileId, pluginId, version };
  const trialExpected = structuredClone(expected);
  trialExpected.handoff.marker = `<!-- openai-plugin-release:${pluginId}@${version} -->`;
  assert.equal(evaluateReleaseCompletion(fixture, trialExpected).status, "success", profileId);

  for (const invalidMarker of [
    `<!-- openai-plugin-release:wrong-id@${version} -->`,
    `<!-- openai-plugin-release:${pluginId}@9.9.9 -->`,
  ]) {
    assert.equal(
      evaluateReleaseCompletion(fixture, {
        ...trialExpected,
        handoff: { ...trialExpected.handoff, marker: invalidMarker },
      }).reason,
      "openai_handoff_invalid",
    );
  }
}

for (const state of ["open", "closed"]) {
  const fixture = observation();

  const issue = {
    number: 114,
    state,
    html_url: "https://github.com/example/example/issues/114",
    user: { type: "Bot" },
    body: `${expected.handoff.marker}\n\nmanual state`,
  };

  fixture.issues = [issue];

  const result = evaluateReleaseCompletion(fixture, {
    ...expected,
    handoff: { ...expected.handoff, issueUrl: issue.html_url, issueState: state },
  });

  assert.equal(result.status, "success", `unchanged plugin with ${state} issue must pass`);
  assert.equal(result.issue.state, state);
}

for (const handoff of [
  { status: "created", reason: "plugin_version_changed" },
  { status: "noop", reason: "issue_already_exists" },
]) {
  const fixture = observation();

  const issue = {
    number: 121,
    state: "open",
    html_url: "https://github.com/example/example/issues/121",
    user: { type: "User", login: "servrox" },
    body: `${expected.handoff.marker}\n\nnew handoff`,
  };

  fixture.issues = [issue];

  const result = evaluateReleaseCompletion(fixture, {
    ...expected,
    handoff: {
      ...handoff,
      pluginVersionChanged: true,
      issueUrl: issue.html_url,
      issueState: issue.state,
      marker: expected.handoff.marker,
    },
  });

  assert.equal(result.status, "success", `${handoff.status}/${handoff.reason} must pass`);
}

const missingEvidence = observation();

missingEvidence.evidenceRuns = [];

assert.equal(
  evaluateReleaseCompletion(missingEvidence, expected).reason,
  "post_release_evidence_not_visible",
);

for (const status of ["queued", "in_progress"]) {
  const fixture = observation();
  fixture.evidenceRuns = [evidence(status, null)];
  const result = evaluateReleaseCompletion(fixture, expected);
  assert.equal(result.status, "pending");
  assert.equal(result.reason, "post_release_evidence_running");
}

const failedEvidence = observation();

failedEvidence.evidenceRuns = [evidence("completed", "failure")];

assert.equal(
  evaluateReleaseCompletion(failedEvidence, expected).reason,
  "post_release_evidence_failed",
);

const staleEvidence = observation();

staleEvidence.evidenceRuns = [evidence("completed", "success", "2026-09-28T00:00:15Z")];

assert.equal(
  evaluateReleaseCompletion(staleEvidence, expected).reason,
  "post_release_evidence_stale",
);

for (const [mutate, reason] of [
  [(fixture) => (fixture.tag.commit = "d".repeat(40)), "release_tag_commit_mismatch"],
  [(fixture) => (fixture.tag.annotated = false), "release_tag_not_annotated"],
  [(fixture) => fixture.release.assets.pop(), "release_asset_set_mismatch"],
  [
    (fixture) =>
      fixture.release.assets.push({ ...fixture.release.assets[0], id: 9, name: "extra.zip" }),
    "release_asset_set_mismatch",
  ],
  [
    (fixture) => (fixture.release.assets[0].digest = `sha256:${"d".repeat(64)}`),
    "release_asset_digest_mismatch",
  ],
  [
    (fixture) => fixture.pullRequest.labels.push({ name: "autorelease: pending" }),
    "release_pull_request_labels_incomplete",
  ],
  [(fixture) => (fixture.pullRequest.labels = []), "release_pull_request_labels_incomplete"],
]) {
  const fixture = observation();
  mutate(fixture);
  assert.equal(evaluateReleaseCompletion(fixture, expected).reason, reason);
}

const wrongMarker = {
  ...expected,
  handoff: {
    ...expected.handoff,
    marker: "<!-- openai-plugin-release:stark-ai-developer@9.9.9 -->",
  },
};

assert.equal(
  evaluateReleaseCompletion(observation(), wrongMarker).reason,
  "openai_handoff_invalid",
);

const duplicateIssue = observation();

duplicateIssue.issues = [1, 2].map((number) => ({
  number,
  state: "open",
  html_url: `https://github.com/example/example/issues/${number}`,
  user: { type: "Bot" },
  body: expected.handoff.marker,
}));

assert.equal(
  evaluateReleaseCompletion(duplicateIssue, expected).reason,
  "openai_handoff_duplicate",
);

await Promise.all(
  [
    [{ observe: null }, /release completion requires an observer/u],
    [{ maxWaitMs: 0 }, /maxWaitMs must be a positive integer/u],
    [{ pollIntervalMs: 0 }, /pollIntervalMs must be a positive integer/u],
  ].map(([invalidOptions, expectedError]) =>
    assert.rejects(
      waitForReleaseCompletion({ observe: observation, expected, ...invalidOptions }),
      expectedError,
    ),
  ),
);

let clock = 0;

await assert.rejects(
  waitForReleaseCompletion({
    observe: () => missingEvidence,
    expected,
    maxWaitMs: 30,
    pollIntervalMs: 15,
    now: () => clock,
    sleep: (milliseconds) => {
      clock += milliseconds;

      return Promise.resolve();
    },
  }),
  (error) =>
    error instanceof ReleaseCompletionError &&
    error.result.reason === "post_release_evidence_timeout",
);

const requestArgs = [];
const transportFixture = observation();
const tagObjectSha = "d".repeat(40);

const transportResponses = new Map([
  ["repos/example/example/releases/latest", transportFixture.release],
  ["repos/example/example/releases/25/assets?per_page=100", [transportFixture.release.assets]],
  [`repos/example/example/git/ref/tags/${tag}`, { object: { type: "tag", sha: tagObjectSha } }],
  [
    `repos/example/example/git/tags/${tagObjectSha}`,
    { object: { type: "commit", sha: releaseSha } },
  ],
  ["repos/example/example/issues/120", transportFixture.pullRequest],
  ["repos/example/example/issues?state=all&per_page=100", [[]]],
]);

const fakeExecute = (_command, args, { binary } = {}) => {
  requestArgs.push(args);
  const endpoint = args.at(-1);

  if (endpoint === "repos/example/example/releases/assets/3") {
    return Buffer.from(JSON.stringify(transportFixture.subject));
  }

  const value = endpoint.includes("actions/workflows/post-release-evidence.yml/runs?")
    ? [{ workflow_runs: transportFixture.evidenceRuns }]
    : transportResponses.get(endpoint);

  if (value === undefined) {
    throw new Error(`unexpected endpoint ${endpoint}`);
  }

  const serialized = JSON.stringify(value);

  return binary ? Buffer.from(serialized) : serialized;
};

const collected = collectReleaseCompletionObservation(
  expected,
  createGithubReadTransport(fakeExecute),
);

assert.equal(evaluateReleaseCompletion(collected, expected).status, "success");

assert.ok(requestArgs.length > 0);

for (const args of requestArgs) {
  assert.equal(args[args.indexOf("--method") + 1], "GET");
  assert.ok(!args.includes("POST") && !args.includes("PATCH") && !args.includes("DELETE"));
}

const successSummary = renderReleaseCompletionSummary(
  evaluateReleaseCompletion(observation(), expected),
  expected,
  "700",
);

assert.equal((successSummary.match(/Next action:/gu) ?? []).length, 1);

const failureSummary = renderReleaseCompletionSummary(
  evaluateReleaseCompletion(failedEvidence, expected),
  expected,
  "700",
);

assert.match(failureSummary, /GitHub Release may already be published/u);

assert.match(failureSummary, /gh run rerun 700 --failed/u);

assert.equal((failureSummary.match(/Next action:/gu) ?? []).length, 1);

console.log("Release completion fixtures passed.");
