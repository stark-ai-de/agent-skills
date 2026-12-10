import assert from "node:assert/strict";
import { archiveReceipt } from "./post-release-archive-fixture.mjs";
import { manualReceiptFixture, validateFixture } from "./post-release-receipt-fixtures.mjs";

const lyingArchiveLifecycle = archiveReceipt();

lyingArchiveLifecycle.lifecycle.operations.add.status = "not_run";

assert.equal(validateFixture(lyingArchiveLifecycle).ok, false);

const tamperedArchive = archiveReceipt();

tamperedArchive.artifacts[0].publishedSha256 = "d".repeat(64);

assert.equal(validateFixture(tamperedArchive).ok, false);

const wrongSourceDigest = archiveReceipt();

wrongSourceDigest.attestation.sourceDigest = "d".repeat(40);

assert.equal(validateFixture(wrongSourceDigest).ok, false);

for (const mutate of [
  (receipt) => {
    delete receipt.attestation.sourceDigest;
  },
  (receipt) => {
    delete receipt.attestation.signerWorkflow;
  },
  (receipt) => {
    receipt.attestation.signerWorkflow =
      "stark-ai-de/agent-skills/.github/workflows/attest-release.yml";
  },
  (receipt) => {
    delete receipt.attestation.signerDigest;
  },
  (receipt) => {
    receipt.attestation.signerDigest = "d".repeat(40);
  },
  (receipt) => {
    delete receipt.attestation.sourceRef;
  },
  (receipt) => {
    receipt.attestation.sourceRef = "refs/tags/v0.20.0";
  },
  (receipt) => {
    delete receipt.verifier;
  },
  (receipt) => {
    delete receipt.verifier.workflowSha;
  },
  (receipt) => {
    receipt.verifier.workflowSha = "short";
  },
  (receipt) => {
    delete receipt.verifier.workflowRef;
  },
  (receipt) => {
    receipt.verifier.workflowRef =
      "stark-ai-de/agent-skills/.github/workflows/attest-release.yml@refs/heads/main";
  },
  (receipt) => {
    delete receipt.verifier.protectedDefaultBranch;
  },
  (receipt) => {
    receipt.verifier.protectedDefaultBranch = false;
  },
]) {
  const invalidBinding = archiveReceipt();
  mutate(invalidBinding);
  assert.equal(validateFixture(invalidBinding).ok, false);
}

const wrongTag = manualReceiptFixture();

wrongTag.release.tag = "main";

assert.equal(validateFixture(wrongTag).ok, false);

for (const forbiddenText of [
  "raw prompt: do something private",
  "transcript: user supplied text",
  "api_key=not-a-real-key",
  "https://internal.example.test/service",
  "localhost:8080",
]) {
  const receipt = manualReceiptFixture();
  receipt.reason = forbiddenText;
  const result = validateFixture(receipt);
  assert.equal(result.ok, false, `sanitizer accepted forbidden text: ${forbiddenText}`);
  assert.match(result.stderr, /Post-release receipt validation errors/u);
}
