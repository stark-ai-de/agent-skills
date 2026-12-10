import os from "node:os";
import { appendGithubOutput } from "../release/openai-issue-cli-io.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { buildOpenAiReleasePlan } from "../release/reconcile-openai-plugin-issue.mjs";

import { concurrentPublicationRuns } from "../release/openai-issue-github.mjs";
import { selectPreviousPluginRelease } from "../release/openai-issue-release-history.mjs";
import { releaseIssueFixtures } from "./openai-release-issue-fixtures.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const reproducibilitySource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/release/verify-release-reproducibility.mjs"),
  "utf-8",
);

const reproducibilityEvidenceSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/lib/release-reproducibility-evidence.mjs"),
  "utf-8",
);

assert.match(reproducibilitySource, /buildEvidence\(/u);

assert.match(reproducibilityEvidenceSource, /schemaVersion: 2/u);

assert.doesNotMatch(
  reproducibilitySource + reproducibilityEvidenceSource,
  /worksheetPath|worksheetSha256/u,
);

const { listing, releaseSha, archiveSha, subject, release, previousRelease, previousSubject } =
  releaseIssueFixtures;

const created = buildOpenAiReleasePlan({
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues: [],
});

assert.equal(created.status, "create");

assert.equal(created.pluginVersionChanged, true);

const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), "openai-issue-output-"));

try {
  const outputPath = path.join(outputRoot, "github-output");
  appendGithubOutput(outputPath, created);
  assert.deepEqual(fs.readFileSync(outputPath, "utf-8").trimEnd().split("\n"), [
    "status=create",
    "reason=plugin_version_changed",
    "plugin_version_changed=true",
    `marker=${created.marker}`,
    "issue_url=",
    "issue_state=",
  ]);
} finally {
  fs.rmSync(outputRoot, { recursive: true, force: true });
}

assert.equal(created.title, "Release OpenAI Plugin");

assert.ok(
  created.body.startsWith(
    `<!-- openai-plugin-release:stark-ai-developer@${listing.plugin.version} -->`,
  ),
);

assert.match(created.body, /Post-release Evidence/u);

assert.match(created.body, /does not assert an OpenAI upload, approval, or public portal state/u);

assert.match(created.body, /openai\.zip/u);

assert.match(created.body, new RegExp(archiveSha, "u"));

assert.doesNotMatch(created.body, /organization ID|verified identity|submission ID/iu);

for (const state of ["open", "closed"]) {
  const existing = buildOpenAiReleasePlan({
    repository: "example/example",
    tag: release.tag_name,
    releaseSha,
    release,
    listing,
    subject,
    previousRelease,
    previousSubject,
    issues: [
      {
        number: 12,
        state,
        user: { type: "Bot" },
        author_association: "NONE",
        body: `${created.marker}\n\nmanual work`,
        html_url: "https://github.com/example/example/issues/12",
      },
    ],
  });

  assert.equal(existing.status, "noop");
  assert.equal(existing.reason, "issue_already_exists");
}

const manualMaintainerIssue = buildOpenAiReleasePlan({
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues: [
    {
      number: 13,
      state: "open",
      user: { type: "User", login: "servrox" },
      author_association: "MEMBER",
      body: `${created.marker}\n\nmanual retry`,
    },
  ],
});

assert.equal(manualMaintainerIssue.status, "noop");

assert.equal(manualMaintainerIssue.reason, "issue_already_exists");

for (const state of ["open", "closed"]) {
  for (const authorAssociation of ["MEMBER", "OWNER", "COLLABORATOR"]) {
    for (const login of ["unapproved-maintainer", undefined]) {
      const unauthorizedManualIssue = buildOpenAiReleasePlan({
        repository: "example/example",
        tag: release.tag_name,
        releaseSha,
        release,
        listing,
        subject,
        previousRelease,
        previousSubject,
        issues: [
          {
            number: 15,
            state,
            user: { type: "User", login },
            author_association: authorAssociation,
            body: `${created.marker}\n\nunauthorized manual match`,
          },
        ],
      });

      assert.equal(
        unauthorizedManualIssue.status,
        "create",
        `${state} ${authorAssociation} issue from ${login ?? "a missing login"} must not suppress the handoff`,
      );
      assert.notEqual(unauthorizedManualIssue.reason, "issue_already_exists");
    }
  }
}

const caseInsensitiveMaintainerIssue = buildOpenAiReleasePlan({
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues: [
    {
      number: 16,
      state: "closed",
      user: { type: "User", login: "ServRox" },
      author_association: "NONE",
      body: `${created.marker}\n\ncompleted manual handoff`,
    },
  ],
});

assert.equal(caseInsensitiveMaintainerIssue.status, "noop");

assert.equal(caseInsensitiveMaintainerIssue.reason, "issue_already_exists");

const spoofedPublicIssue = buildOpenAiReleasePlan({
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject,
  issues: [
    {
      number: 14,
      state: "open",
      user: { type: "User" },
      author_association: "NONE",
      body: `${created.marker}\n\nuntrusted marker`,
    },
  ],
});

assert.equal(spoofedPublicIssue.status, "create");

const unchanged = buildOpenAiReleasePlan({
  repository: "example/example",
  tag: release.tag_name,
  releaseSha,
  release,
  listing,
  subject,
  previousRelease,
  previousSubject: { pluginVersion: listing.plugin.version },
  issues: [],
});

assert.equal(unchanged.status, "noop");

assert.equal(unchanged.reason, "plugin_version_unchanged");

assert.equal(unchanged.pluginVersionChanged, false);

for (const state of ["open", "closed"]) {
  const issue = {
    number: 114,
    state,
    user: { type: "Bot" },
    body: `${created.marker}\n\nmanual state`,
    html_url: "https://github.com/example/example/issues/114",
  };

  const unchangedWithIssue = buildOpenAiReleasePlan({
    repository: "example/example",
    tag: release.tag_name,
    releaseSha,
    release,
    listing,
    subject,
    previousRelease,
    previousSubject: { pluginVersion: listing.plugin.version },
    issues: [issue],
  });

  assert.equal(unchangedWithIssue.status, "noop");
  assert.equal(unchangedWithIssue.reason, "plugin_version_unchanged");
  assert.equal(unchangedWithIssue.pluginVersionChanged, false);
  assert.equal(unchangedWithIssue.issue.state, state);
}

assert.equal(
  selectPreviousPluginRelease(
    [
      { tag_name: "v0.20.1", draft: false, prerelease: false },
      { tag_name: "v0.24.0", draft: false, prerelease: false },
      { tag_name: "v0.26.0", draft: false, prerelease: false },
      { tag_name: "v0.23.0", draft: false, prerelease: true },
    ],
    "0.25.0",
  ).tag_name,
  "v0.24.0",
);

assert.equal(selectPreviousPluginRelease([], "0.25.0"), null);

assert.deepEqual(
  concurrentPublicationRuns(
    [
      { id: 41, status: "in_progress" },
      { id: 42, status: "queued" },
      { id: 43, status: "completed" },
    ],
    "41",
  ),
  [{ id: 42, status: "queued" }],
);

await import("./openai-release-issue-rejection-cases.mjs");

await import("./openai-release-issue-transport-cases.mjs");

await import("./openai-release-issue-history-cases.mjs");

console.log("OpenAI plugin release issue fixtures passed.");
