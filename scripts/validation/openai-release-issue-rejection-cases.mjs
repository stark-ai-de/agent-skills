import assert from "node:assert/strict";
import { inc } from "semver";
import { buildOpenAiReleasePlan } from "../release/reconcile-openai-plugin-issue.mjs";
import { releaseIssueFixtures } from "./openai-release-issue-fixtures.mjs";

const { listing, releaseSha, subject, release, previousRelease, previousSubject } =
  releaseIssueFixtures;

assert.throws(
  () =>
    buildOpenAiReleasePlan({
      repository: "example/example",
      tag: release.tag_name,
      releaseSha,
      release,
      listing,
      subject: { ...subject, pluginVersion: "1.5.0" },
      previousRelease,
      previousSubject,
      issues: [],
    }),
  /does not match listing\.plugin\.version/u,
);

assert.throws(
  () =>
    buildOpenAiReleasePlan({
      repository: "example/example",
      tag: release.tag_name,
      releaseSha,
      release,
      listing: {
        ...listing,
        publisher: { ...listing.publisher, openaiOrganizationId: "synthetic" },
      },
      subject,
      previousRelease,
      previousSubject,
      issues: [],
    }),
  /private publisher fields/u,
);

assert.throws(
  () =>
    buildOpenAiReleasePlan({
      repository: "example/example",
      tag: release.tag_name,
      releaseSha,
      release,
      listing,
      subject,
      previousRelease,
      previousSubject: { pluginVersion: inc(listing.plugin.version, "minor") },
      issues: [],
    }),
  /decreased/u,
);
