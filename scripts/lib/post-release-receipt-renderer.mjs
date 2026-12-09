import { archiveReceipt, envValue } from "./post-release-archive-receipt.mjs";
import { releaseCheckCounts, releaseOutcome, statusesForRelease } from "./post-release-checks.mjs";

const LIFECYCLE_OPERATIONS = ["add", "enable", "disable", "update", "remove"];

const lifecycle = function lifecycle(operations) {
  return { operations };
};

const nonClientLifecycle = function nonClientLifecycle(reason) {
  return lifecycle(
    Object.fromEntries(
      LIFECYCLE_OPERATIONS.map((operation) => [operation, { status: "not_applicable", reason }]),
    ),
  );
};

const renderPreRelease = function renderPreRelease() {
  return archiveReceipt({
    receiptType: "pre_release_archive",
    status: "pass",
    evidenceClass: "repo-verified",
    packageStatus: "pass",
    archiveSubjectsStatus: "pass",
    attestationStatus: "verified",
    client: { name: "GitHub Actions", surface: "pre-publication-publisher" },
    tests: {
      ids: ["PRE-RELEASE-PACKAGE", "PRE-RELEASE-IDENTITY", "PRE-RELEASE-ATTESTATION"],
      commandFamily: "verify_release_subjects;actions_attest;gh_attestation_verify",
      counts: { total: 3, passed: 3, blocked: 0, notRun: 0, notApplicable: 0 },
    },
    lifecycle: nonClientLifecycle("not_a_client_lifecycle_receipt"),
    blockers: [],
    reason: "validated_release_subjects_attested_before_publication",
    artifactRole: "publication-subject",
    event: "workflow_dispatch",
  });
};

const renderPostRelease = function renderPostRelease() {
  const tag = envValue("RECEIPT_TAG");
  const historical = tag === "v0.19.1";

  const { packageStatus, assetStatus, attestationStatus } = statusesForRelease(
    historical,
    envValue,
  );

  const { status, reason } = releaseOutcome(
    historical,
    packageStatus,
    assetStatus,
    attestationStatus,
  );

  const counts = releaseCheckCounts([packageStatus, assetStatus, attestationStatus]);

  const blockers = [
    ...(packageStatus === "blocked" ? ["tag_bound_archive_rebuild_failed"] : []),
    ...(assetStatus === "blocked" ? ["published_release_subjects_mismatch"] : []),
    ...(attestationStatus === "blocked" ? ["tag_bound_attestation_verification_failed"] : []),
    ...(historical ? ["historical_unsigned_release_not_pre_publication_attested"] : []),
  ];

  return archiveReceipt({
    receiptType: "post_release_archive",
    status,
    evidenceClass: historical ? "historical" : "repo-verified",
    packageStatus,
    archiveSubjectsStatus: assetStatus,
    attestationStatus,
    verifier: {
      workflowRef: envValue("VERIFIER_REF"),
      workflowSha: envValue("VERIFIER_SHA"),
      protectedDefaultBranch: envValue("PROTECTED_DEFAULT_BRANCH") === "true",
    },
    artifactRole: "verification-subject",
    client: { name: "GitHub Actions", surface: "post-release-verifier" },
    tests: {
      ids: ["POST-RELEASE-PACKAGE", "POST-RELEASE-RELEASE-SUBJECTS", "POST-RELEASE-ATTESTATION"],
      commandFamily:
        "git_checkout;prepare_release_subjects;gh_release_download;compare_release_subjects;gh_attestation_verify",
      counts,
    },
    lifecycle: nonClientLifecycle("not_a_client_lifecycle_receipt"),
    blockers,
    reason,
  });
};

export const renderReceipt = function renderReceipt(kind) {
  switch (kind) {
    case "pre_release_archive": {
      return renderPreRelease();
    }

    case "post_release_archive": {
      return renderPostRelease();
    }

    default: {
      throw new Error(`Unknown receipt render kind: ${kind}`);
    }
  }
};
