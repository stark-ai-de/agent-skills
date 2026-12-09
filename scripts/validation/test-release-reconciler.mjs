import assert from "node:assert/strict";
import { attestationFailureKind } from "../release/github-release-attestations.mjs";
import { expectedRelease, plan, release, releaseSha } from "./release-reconciler-fixtures.mjs";

for (const message of [
  "API request failed: HTTP 404: Not Found (https://api.github.com/repos/owner/repo/attestations/sha256:abc)",
  "failed to fetch attestations: status code 404",
  "API request failed: No attestations found",
]) {
  assert.equal(attestationFailureKind({ stderr: message }), "missing");
}

for (const message of [
  "API request failed: HTTP 403: Forbidden",
  "API request failed: HTTP 500: Internal Server Error",
  "API request failed: connection reset",
]) {
  assert.equal(attestationFailureKind({ stderr: message }), "error");
}

await import("./release-reconciler-asset-cases.mjs");

assert.deepEqual(
  plan().operations.map((operation) => operation.type),
  ["create_tag", "create_draft", "upload_asset", "upload_asset", "upload_asset", "publish_draft"],
  "fresh publication must create an annotated tag, draft, all three assets, and publish last",
);

assert.equal(plan().requiresAttestation, true);

assert.equal(plan().attestationVerificationRequired, true);

assert.equal(
  plan({ expectedRelease: { ...expectedRelease, title: "v0.20.1" } }).reason,
  "invalid_expected_release_metadata",
);

const tagOnly = plan({ tagCommit: releaseSha });

assert.deepEqual(
  tagOnly.operations.map((operation) => operation.type),
  ["create_draft", "upload_asset", "upload_asset", "upload_asset", "publish_draft"],
);

assert.equal(
  plan({ tagCommit: releaseSha, tagAnnotated: false }).reason,
  "release_tag_must_be_annotated",
  "tag-only recovery must reject a lightweight release tag",
);

const partialDraft = plan({
  tagCommit: releaseSha,
  release: release({ openai: "exact", portable: "missing" }),
});

assert.deepEqual(partialDraft.operations, [
  { type: "upload_asset", name: "portable.zip" },
  { type: "publish_draft" },
]);

assert.equal(partialDraft.reason, "resume_draft_release");

const staleDraft = plan({
  tagCommit: releaseSha,
  release: release({ title: "stale title" }),
  attestationStatus: "valid",
});

assert.deepEqual(staleDraft.operations, [
  { type: "update_draft_metadata" },
  { type: "publish_draft" },
]);

assert.equal(staleDraft.reason, "repair_draft_release_metadata");

const draftWithoutTag = plan({
  release: release({ openai: "exact", portable: "missing" }),
});

assert.deepEqual(draftWithoutTag.operations, [
  { type: "create_tag" },
  { type: "upload_asset", name: "portable.zip" },
  { type: "publish_draft" },
]);

const completedDraft = plan({
  tagCommit: releaseSha,
  release: release(),
  attestationStatus: "valid",
});

assert.deepEqual(completedDraft.operations, [{ type: "publish_draft" }]);

assert.equal(completedDraft.requiresAttestation, false);

const publishedExact = plan({
  tagCommit: releaseSha,
  release: release({ draft: false }),
  attestationStatus: "valid",
});

assert.equal(publishedExact.status, "satisfied");

assert.equal(publishedExact.reason, "published_release_matches");

assert.equal(
  publishedExact.postReleaseDispatchRequired,
  true,
  "a satisfied release without observed evidence must recover the dispatch",
);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ draft: false }),
    attestationStatus: "valid",
    postReleaseEvidenceDispatched: true,
  }).postReleaseDispatchRequired,
  false,
);

for (const mismatchedPublishedRelease of [
  release({ draft: false, title: "stale title" }),
  release({ draft: false, bodySha256: "d".repeat(64) }),
  release({ draft: false, prerelease: true }),
]) {
  assert.equal(
    plan({
      tagCommit: releaseSha,
      release: mismatchedPublishedRelease,
      attestationStatus: "valid",
    }).reason,
    "published_release_metadata_mismatch",
  );
}

assert.equal(plan({ release: release({ title: null }) }).reason, "unknown_release_metadata");

assert.equal(
  plan({ release: release({ unexpectedAssetNames: ["unexpected.zip"] }) }).reason,
  "unexpected_release_assets:unexpected.zip",
);

const publishedRepair = plan({
  tagCommit: releaseSha,
  release: release({ draft: false, openai: "missing", portable: "exact" }),
  attestationStatus: "valid",
});

assert.equal(publishedRepair.status, "planned");

assert.deepEqual(publishedRepair.operations, [{ type: "upload_asset", name: "openai.zip" }]);

assert.equal(publishedRepair.requiresAttestation, false);

assert.equal(publishedRepair.attestationVerificationRequired, true);

const publishedJsonRepair = plan({
  tagCommit: releaseSha,
  release: release({ draft: false, subject: "missing" }),
  attestationStatus: "valid",
});

assert.equal(publishedJsonRepair.status, "planned");

assert.deepEqual(publishedJsonRepair.operations, [
  { type: "upload_asset", name: "release-subject.json" },
]);

const publishedJsonRepairWithoutAttestation = plan({
  tagCommit: releaseSha,
  release: release({
    draft: false,
    subject: "missing",
    zipAssetsCreatedBeforePublication: true,
  }),
  attestationStatus: "missing",
});

assert.equal(publishedJsonRepairWithoutAttestation.status, "planned");

assert.equal(publishedJsonRepairWithoutAttestation.attestationVerificationRequired, false);

assert.deepEqual(publishedJsonRepairWithoutAttestation.operations, [
  { type: "upload_asset", name: "release-subject.json" },
]);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ draft: false, subject: "missing" }),
    attestationStatus: "missing",
  }).reason,
  "published_release_json_repair_chronology_ambiguous",
  "JSON-only repair must prove both ZIPs predate publication",
);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({
      draft: false,
      immutable: true,
      openai: "missing",
      portable: "exact",
    }),
    attestationStatus: "valid",
  }).reason,
  "published_release_cannot_accept_missing_assets",
);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ draft: false, openai: "missing", portable: "exact" }),
    attestationStatus: "missing",
  }).reason,
  "published_release_missing_valid_publish_attestation",
  "published recovery must not create a post-publication attestation",
);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ draft: false }),
    attestationStatus: "missing",
  }).status,
  "blocked",
);

const completedJsonRepairWithoutAttestation = plan({
  tagCommit: releaseSha,
  release: release({
    draft: false,
    metadataAssetAddedAfterPublication: true,
    zipAssetsCreatedBeforePublication: true,
  }),
  attestationStatus: "missing",
});

assert.equal(completedJsonRepairWithoutAttestation.status, "satisfied");

assert.equal(
  completedJsonRepairWithoutAttestation.reason,
  "published_json_repair_matches_without_publish_attestation",
);

assert.equal(completedJsonRepairWithoutAttestation.postReleaseDispatchRequired, true);

assert.equal(completedJsonRepairWithoutAttestation.attestationVerificationRequired, false);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({
      draft: false,
      metadataAssetAddedAfterPublication: true,
      zipAssetsCreatedBeforePublication: true,
    }),
    attestationStatus: "missing",
    postReleaseEvidenceDispatched: true,
  }).postReleaseDispatchRequired,
  false,
);

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ draft: false }),
    attestationStatus: "valid",
    latestRelease: { id: 99, tagName: "v0.20.1" },
  }).reason,
  "published_release_is_not_latest",
  "a stable target is satisfied only when the latest endpoint identifies it",
);

await import("./release-reconciler-policy-cases.mjs");

await import("./release-reconciler-apply-cases.mjs");

await import("./release-reconciler-workflow-cases.mjs");

console.log("GitHub release reconciliation state-machine fixtures passed.");
