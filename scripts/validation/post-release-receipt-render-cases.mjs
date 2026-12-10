import fs from "node:fs";
import path from "node:path";
import { repositoryRoot } from "./post-release-case-process.mjs";
import {
  assertOptionalReceiptEnvironment,
  assertPreReleaseReceiptMembership,
} from "./release-workflow-fixtures.mjs";
import assert from "node:assert/strict";
import {
  lifecycleOperation,
  renderFixture,
  validateFixture,
} from "./post-release-receipt-fixtures.mjs";

const renderSourceCommit = "e".repeat(40);
const renderOpenaiSha = "f".repeat(64);
const renderPortableSha = "0".repeat(64);

const renderArchiveEnvironment = {
  RECEIPT_TAG: "v0.20.0",
  SOURCE_COMMIT: renderSourceCommit,
  EVENT_NAME: "workflow_dispatch",
  REPOSITORY: "stark-ai-de/agent-skills",
  SOURCE_REF: "refs/heads/main",
  SIGNER_WORKFLOW: "stark-ai-de/agent-skills/.github/workflows/publish-release.yml",
  SIGNER_DIGEST: renderSourceCommit,
  VERIFIER_REF:
    "stark-ai-de/agent-skills/.github/workflows/post-release-evidence.yml@refs/heads/main",
  VERIFIER_SHA: "1".repeat(40),
  PROTECTED_DEFAULT_BRANCH: "true",
  OPENAI_SHA: renderOpenaiSha,
  PORTABLE_SHA: renderPortableSha,
  OPENAI_BYTES: "128",
  PORTABLE_BYTES: "256",
};

const expectedArchiveLifecycle = {
  add: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
  enable: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
  disable: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
  update: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
  remove: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
};

const preReleaseRendered = renderFixture("pre_release_archive", {
  ...renderArchiveEnvironment,
});

assert.equal(preReleaseRendered.status, "pass");

assert.deepEqual(preReleaseRendered.lifecycle.operations, expectedArchiveLifecycle);

const postReleaseRendered = renderFixture("post_release_archive", {
  ...renderArchiveEnvironment,
  PACKAGE_STATUS: "pass",
  ASSET_STATUS: "pass",
  PUBLISHED_OPENAI_SHA: renderOpenaiSha,
  PUBLISHED_PORTABLE_SHA: renderPortableSha,
  ATTESTATION_STATUS: "verified",
});

assert.equal(postReleaseRendered.status, "pass");

assert.deepEqual(postReleaseRendered.lifecycle.operations, expectedArchiveLifecycle);

const assetMismatchRendered = renderFixture("post_release_archive", {
  ...renderArchiveEnvironment,
  PACKAGE_STATUS: "pass",
  ASSET_STATUS: "blocked",
  PUBLISHED_OPENAI_SHA: "1".repeat(64),
  PUBLISHED_PORTABLE_SHA: renderPortableSha,
  ATTESTATION_STATUS: "verified",
});

assert.equal(assetMismatchRendered.status, "blocked");

assert.equal(assetMismatchRendered.attestation.status, "blocked");

const preparationBlockedRendered = renderFixture("post_release_archive", {
  ...renderArchiveEnvironment,
  PACKAGE_STATUS: "blocked",
  ASSET_STATUS: "blocked",
  ATTESTATION_STATUS: "blocked",
});

assert.equal(preparationBlockedRendered.status, "blocked");

assert.ok(preparationBlockedRendered.blockers.includes("tag_bound_archive_rebuild_failed"));

assert.equal(
  renderFixture("post_release_archive", {
    ...renderArchiveEnvironment,
    PACKAGE_STATUS: "pass",
    ASSET_STATUS: "pass",
    PUBLISHED_OPENAI_SHA: renderOpenaiSha,
    PUBLISHED_PORTABLE_SHA: renderPortableSha,
    ATTESTATION_STATUS: "blocked",
  }).status,
  "blocked",
);

const historicalRendered = renderFixture("post_release_archive", {
  ...renderArchiveEnvironment,
  RECEIPT_TAG: "v0.19.1",
  SOURCE_COMMIT: "35101f206b2416b2ac5a5fb7205fdd65c3f843b1",
  PACKAGE_STATUS: "not_applicable",
  ASSET_STATUS: "not_applicable",
  ATTESTATION_STATUS: "not-pre-publication-attested",
});

assert.equal(historicalRendered.status, "retrospective");

assert.deepEqual(historicalRendered.lifecycle.operations, expectedArchiveLifecycle);

assert.deepEqual(historicalRendered.blockers, [
  "historical_unsigned_release_not_pre_publication_attested",
]);

assert.equal(historicalRendered.artifacts.length, 2);

assert.deepEqual(historicalRendered.attestation.subjects, []);

assert.equal(historicalRendered.tests.counts.passed, 0);

assert.equal(historicalRendered.tests.counts.notApplicable, 3);

const historicalMismatchRendered = renderFixture("post_release_archive", {
  ...renderArchiveEnvironment,
  RECEIPT_TAG: "v0.19.1",
  SOURCE_COMMIT: "35101f206b2416b2ac5a5fb7205fdd65c3f843b1",
  PACKAGE_STATUS: "blocked",
  ASSET_STATUS: "not_applicable",
  ATTESTATION_STATUS: "blocked",
});

assert.equal(historicalMismatchRendered.status, "blocked");

assert.equal(historicalMismatchRendered.artifacts.length, 0);

assertOptionalReceiptEnvironment({
  workflow: fs.readFileSync(
    path.join(repositoryRoot, ".github/workflows/post-release-evidence.yml"),
    "utf-8",
  ),
  environment: renderArchiveEnvironment,
  renderFixture,
});

assertPreReleaseReceiptMembership({
  root: repositoryRoot,
  workflow: fs.readFileSync(
    path.join(repositoryRoot, ".github/workflows/publish-release.yml"),
    "utf-8",
  ),
  environment: renderArchiveEnvironment,
  validateFixture,
});
