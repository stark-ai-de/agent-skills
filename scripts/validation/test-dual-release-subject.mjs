import { assertPublishedPackageVersions } from "./published-package-version-fixtures.mjs";
import { assertOptionalSubjects } from "./optional-subject-fixtures.mjs";
import { assertRegisteredPlugin } from "./registered-plugin-fixture.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkInvalidSubjects,
  checkRenderedReceipt,
  checkWorkflowReceipt,
} from "./dual-release-receipt-cases.mjs";

import { RELEASE_ZIP_ASSET_NAMES, releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import { planReleaseReconciliation } from "../lib/github-release-reconciliation.mjs";
import { createReleaseSubject, normalizeReleaseSubject } from "../lib/release-subject.mjs";
import { sha256File } from "../lib/release-subject-files.mjs";
import { validateReleaseSubjectDocument } from "../lib/release-subject-validation.mjs";
import { listingForOpenAiIdentity } from "../lib/openai-profiles.mjs";
import { buildOpenAiReleasePlan } from "../release/reconcile-openai-plugin-issue.mjs";
import {
  evaluateReleaseCompletion,
  RELEASE_COMPLETION_ASSETS,
} from "../lib/release-completion.mjs";

assertPublishedPackageVersions();

const root = process.cwd();

const schemaPath = path.join(
  root,
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
);

const receiptSchemaPath = path.join(
  root,
  "skill-evals/stark-ai-developer/evidence/post-release-receipt.schema.json",
);

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dual-release-subject-"));

const archive = (name, content) => {
  const file = path.join(directory, name);
  fs.writeFileSync(file, content);

  return { sha256: sha256File(file), bytes: fs.statSync(file).size };
};

try {
  const skills = archive("openai-skills-only.zip", "skills-only package");
  const tools = archive("openai-tools.zip", "remote-mcp package");
  const portable = archive("portable.zip", "portable package");

  const skillsOnlyProfile = {
    profile: "existing-skills-only",
    pluginId: "stark-ai-developer",
    version: "1.19.6",
    displayName: "stark AI Developer",
    transport: "none",
    archive: "dist/openai/stark-ai-developer-1.19.6.zip",
    listingUrl: "https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
  };

  const openaiProfile = {
    profile: "new-remote",
    pluginId: "stark-ai-developer-tools",
    version: "1.1.6",
    displayName: "stark AI Developer Tools",
    transport: "http",
    archive: "dist/openai/stark-ai-developer-tools-1.1.6.zip",
    url: "https://skills-mcp.stark-ai.de/mcp",
    listingUrl: "https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8",
  };

  const doc = createReleaseSubject({
    status: "pass",
    sourceRevision: { commit: "a".repeat(40), tag: "v0.32.0", state: "clean" },
    releaseVersion: "0.32.0",
    pluginVersion: "1.19.6",
    archiveProfile: "zip-store-v1",
    openaiProfile,
    skillsOnlyProfile,
    openai: tools,
    skillsOnly: skills,
    portable,
  });

  const errors = (value) =>
    validateReleaseSubjectDocument(value, { schemaPath, subjectDirectory: directory });

  assert.equal(doc.schemaVersion, 2);
  assert.deepEqual(errors(doc), []);
  assert.deepEqual(normalizeReleaseSubject(doc), doc);
  assert.deepEqual(releaseAssetNamesForTag("v0.20.1"), ["openai.zip", "portable.zip"]);
  assert.deepEqual(releaseAssetNamesForTag("v0.31.0"), [
    "openai.zip",
    "portable.zip",
    "release-subject.json",
  ]);
  assert.deepEqual(releaseAssetNamesForTag("v0.32.0"), [
    "openai-skills-only.zip",
    "openai-tools.zip",
    "portable.zip",
    "release-subject.json",
  ]);

  const planArgs = {
    tag: "v0.32.0",
    releaseSha: "a".repeat(40),
    expectedRelease: { title: "v0.32.0", bodySha256: "c".repeat(64), prerelease: false },
    attestationStatus: "missing",
  };

  const initialPlan = planReleaseReconciliation(planArgs);
  assert.equal(initialPlan.status, "planned");
  assert.equal(initialPlan.operations.filter((op) => op.type === "upload_asset").length, 4);
  assert.equal(
    planReleaseReconciliation({
      ...planArgs,
      requiredAssetNames: ["openai-tools.zip", "portable.zip"],
    }).status,
    "blocked",
    "a reduced asset set cannot weaken the release gate",
  );

  const published = {
    id: 42,
    tagName: "v0.32.0",
    draft: false,
    immutable: false,
    title: "v0.32.0",
    bodySha256: "c".repeat(64),
    prerelease: false,
    stateChangedAt: "2026-10-28T10:00:00Z",
    unexpectedAssetNames: [],
    zipAssetsCreatedBeforePublication: true,
    metadataAssetAddedAfterPublication: true,
    assets: Object.fromEntries(
      releaseAssetNamesForTag("v0.32.0").map((name) => [name, { status: "exact" }]),
    ),
  };

  const withoutAttestations = planReleaseReconciliation({
    ...planArgs,
    tagCommit: "a".repeat(40),
    tagAnnotated: true,
    release: published,
    latestRelease: { id: 42, tagName: "v0.32.0" },
  });

  assert.equal(
    withoutAttestations.status,
    "blocked",
    "the old two-ZIP JSON repair exception must not cover three ZIPs",
  );

  const listing = JSON.parse(
    fs.readFileSync(path.join(root, "docs/listing/openai/stark-ai-developer.json"), "utf-8"),
  );

  const syntheticSkillsOnlyListing = {
    ...listing,
    plugin: { ...listing.plugin, version: skillsOnlyProfile.version },
  };

  assert.deepEqual(RELEASE_COMPLETION_ASSETS, [...RELEASE_ZIP_ASSET_NAMES, "release-subject.json"]);

  const release = {
    tag_name: "v0.32.0",
    assets: Object.values(doc.subjects).map((item) => ({
      name: item.name,
      digest: `sha256:${item.sha256}`,
      browser_download_url: `https://github.com/example/project/releases/download/v0.32.0/${item.name}`,
    })),
  };

  for (const [profile, profileId, expectedAsset] of [
    [skillsOnlyProfile, "existing-skills-only", "openai-skills-only.zip"],
    [openaiProfile, "new-remote", "openai-tools.zip"],
  ]) {
    const context = {
      repository: "example/project",
      tag: "v0.32.0",
      releaseSha: "a".repeat(40),
      release,
      listing: listingForOpenAiIdentity(syntheticSkillsOnlyListing, profile),
      subject: doc,
      issues: [],
      profileId,
    };

    const handoff = buildOpenAiReleasePlan(context);
    assert.equal(handoff.status, "create");
    assert.ok(handoff.body.includes(expectedAsset));
    assert.ok(handoff.body.includes(profile.listingUrl));
    assert.ok(handoff.body.includes(profile.pluginId));
    assert.throws(
      () =>
        buildOpenAiReleasePlan({
          ...context,
          profileId: profileId === "new-remote" ? "existing-skills-only" : "new-remote",
        }),
      /does not match listing/u,
    );
  }

  const assetRows = Object.values(doc.subjects).map((item) => ({
    name: item.name,
    size: item.bytes,
    digest: `sha256:${item.sha256}`,
    created_at: "2026-10-28T12:00:01Z",
  }));

  assetRows.push({ name: "release-subject.json", size: 1, created_at: "2026-10-28T12:00:01Z" });

  const observation = {
    release: {
      id: 1,
      tag_name: "v0.32.0",
      draft: false,
      prerelease: false,
      assets: assetRows,
      created_at: "2026-10-28T12:00:00Z",
    },
    subject: doc,
    tag: { annotated: true, commit: "a".repeat(40) },
    pullRequest: { labels: ["autorelease: tagged"] },
    issues: [],
    evidenceRuns: [
      {
        id: 1,
        displayTitle: "Post-release Evidence · v0.32.0",
        event: "workflow_dispatch",
        headBranch: "main",
        status: "completed",
        conclusion: "success",
        createdAt: "2026-10-28T12:00:02Z",
      },
    ],
  };

  for (const profile of [skillsOnlyProfile, openaiProfile]) {
    const expected = {
      repository: "example/project",
      tag: "v0.32.0",
      releaseSha: "a".repeat(40),
      releasePullRequest: "1",
      handoff: {
        profileId: profile.profile,
        marker: `<!-- openai-plugin-release:${profile.pluginId}@${profile.version} -->`,
        status: "noop",
        reason: "plugin_version_unchanged",
        pluginVersionChanged: false,
      },
    };

    assert.equal(evaluateReleaseCompletion(observation, expected).status, "success");
    const wrong = structuredClone(expected);
    wrong.handoff.profileId =
      profile.profile === "new-remote" ? "existing-skills-only" : "new-remote";
    assert.equal(evaluateReleaseCompletion(observation, wrong).reason, "openai_handoff_invalid");
    const missing = structuredClone(observation);
    missing.release.assets = missing.release.assets.filter(
      (item) => item.name !== "openai-skills-only.zip",
    );
    assert.equal(evaluateReleaseCompletion(missing, expected).reason, "release_asset_set_mismatch");
  }

  const receiptFixture = { root, directory, skills, tools, portable, receiptSchemaPath };

  checkWorkflowReceipt(receiptFixture);
  checkRenderedReceipt(receiptFixture);

  checkInvalidSubjects({ doc, errors, skillsOnlyProfile, openaiProfile });
  await assertRegisteredPlugin({ directory, doc, errors });
  assertOptionalSubjects({ directory, doc, errors, root });
  console.log("Dual-profile release subject and legacy asset fixtures passed.");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
