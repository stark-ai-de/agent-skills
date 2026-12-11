import assert from "node:assert/strict";
import { archiveReceipt } from "./post-release-archive-fixture.mjs";
import {
  lifecycleOperation,
  manualReceiptFixture,
  validateFixture,
} from "./post-release-receipt-fixtures.mjs";

assert.equal(validateFixture(manualReceiptFixture()).ok, true);

assert.deepEqual(manualReceiptFixture().tests.counts, {
  total: 5,
  passed: 0,
  blocked: 0,
  notRun: 4,
  notApplicable: 1,
});

const passingManualReceipt = manualReceiptFixture();

passingManualReceipt.status = "pass";

passingManualReceipt.evidenceClass = "live-observed";

passingManualReceipt.blockers = [];

passingManualReceipt.reason = "manual_client_lifecycle_verified";

for (const operation of ["add", "enable", "disable", "remove"]) {
  passingManualReceipt.lifecycle.operations[operation] = lifecycleOperation(
    "pass",
    "manual_observation_passed",
  );
}

passingManualReceipt.tests.counts = {
  total: 5,
  passed: 4,
  blocked: 0,
  notRun: 0,
  notApplicable: 1,
};

assert.equal(validateFixture(passingManualReceipt).ok, true);

const staleManualCounts = structuredClone(passingManualReceipt);

staleManualCounts.tests.counts.notRun = 1;

staleManualCounts.tests.counts.notApplicable = 0;

assert.equal(validateFixture(staleManualCounts).ok, false);

const mismatchedManualOperation = structuredClone(passingManualReceipt);

mismatchedManualOperation.lifecycle.operations.disable.status = "blocked";

assert.equal(validateFixture(mismatchedManualOperation).ok, false);

const retrospectiveManualOperation = manualReceiptFixture();

retrospectiveManualOperation.lifecycle.operations.add.status = "retrospective";

assert.equal(validateFixture(retrospectiveManualOperation).ok, false);

const historicalReceipt = manualReceiptFixture();

historicalReceipt.status = "retrospective";

historicalReceipt.evidenceClass = "historical";

historicalReceipt.release.tag = "v0.19.1";

historicalReceipt.release.sourceCommit = "35101f206b2416b2ac5a5fb7205fdd65c3f843b1";

historicalReceipt.release.archiveSubjectsStatus = "not_applicable";

historicalReceipt.attestation.status = "not-pre-publication-attested";

historicalReceipt.blockers = ["historical_unsigned_release_not_pre_publication_attested"];

assert.equal(validateFixture(historicalReceipt).ok, true);

const passingArchive = archiveReceipt();

assert.equal(validateFixture(passingArchive).ok, true);

const missingArchive = archiveReceipt();

missingArchive.artifacts.pop();

assert.equal(validateFixture(missingArchive).ok, false);

const duplicateArchive = archiveReceipt();

duplicateArchive.artifacts[1] = structuredClone(duplicateArchive.artifacts[0]);

assert.equal(validateFixture(duplicateArchive).ok, false);

const unverifiedArchive = archiveReceipt();

unverifiedArchive.attestation.status = "blocked";

assert.equal(validateFixture(unverifiedArchive).ok, false);

const mismatchedAttestationSubject = archiveReceipt();

mismatchedAttestationSubject.attestation.subjects[0].sha256 = "d".repeat(64);

assert.equal(validateFixture(mismatchedAttestationSubject).ok, false);

await import("./post-release-receipt-render-cases.mjs");

await import("./post-release-contract-cases.mjs");

await import("./post-release-subject-cases.mjs");

await import("./post-release-legacy-cases.mjs");

await import("./post-release-receipt-rejection-cases.mjs");

await import("./post-release-receipt-workflow-cases.mjs");

console.log("Post-release receipt and release sequencing fixtures passed.");
