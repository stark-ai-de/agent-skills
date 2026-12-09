import assert from "node:assert/strict";
import {
  planReleaseReconciliation,
  releaseMutationAllowed,
} from "../lib/github-release-reconciliation.mjs";
import {
  releaseAssetCreatedAfterPublication,
  releaseAssetCreatedBeforePublication,
} from "../lib/release-asset-observation.mjs";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import { expectedRelease, plan, release, releaseSha } from "./release-reconciler-fixtures.mjs";

const legacyTag = "v0.20.1";

const legacyPlan = planReleaseReconciliation({
  tag: legacyTag,
  releaseSha,
  expectedRelease: { ...expectedRelease, title: legacyTag },
  tagCommit: null,
  release: null,
  attestationStatus: "missing",
});

assert.deepEqual(
  legacyPlan.operations.map((operation) => operation.type),
  ["create_tag", "create_draft", "upload_asset", "upload_asset", "publish_draft"],
  "v0.20.1 remains the explicit two-asset legacy boundary",
);

assert.deepEqual(releaseAssetNamesForTag("v0.19.1"), [
  "openai.zip",
  "portable.zip",
  "release-subject.json",
]);

assert.equal(releaseMutationAllowed("v0.19.1"), false);

assert.equal(releaseMutationAllowed("v0.20.0"), false);

assert.equal(releaseMutationAllowed("v0.20.1"), false);

assert.equal(releaseMutationAllowed("v0.21.0"), true);

assert.equal(
  releaseAssetCreatedAfterPublication(
    { created_at: "2026-08-26T12:00:01Z" },
    "2026-08-26T12:00:00Z",
  ),
  true,
);

assert.equal(
  releaseAssetCreatedAfterPublication(
    { created_at: "2026-08-26T12:00:00Z" },
    "2026-08-26T12:00:00Z",
  ),
  false,
  "same-second asset creation is ambiguous and must fail closed",
);

assert.equal(releaseAssetCreatedAfterPublication({}, "2026-08-26T12:00:00Z"), false);

assert.equal(
  releaseAssetCreatedBeforePublication(
    { created_at: "2026-08-26T11:59:59Z" },
    "2026-08-26T12:00:00Z",
  ),
  true,
);

assert.equal(
  releaseAssetCreatedBeforePublication(
    { created_at: "2026-08-26T12:00:00Z" },
    "2026-08-26T12:00:00Z",
  ),
  false,
  "same-second ZIP creation is ambiguous and must fail closed",
);

assert.equal(releaseAssetCreatedBeforePublication({}, "2026-08-26T12:00:00Z"), false);

assert.equal(plan({ tagCommit: "b".repeat(40) }).reason, "tag_points_to_different_commit");

assert.equal(
  plan({
    tagCommit: releaseSha,
    release: release({ openai: "conflict", portable: "exact" }),
  }).reason,
  "release_asset_conflict:openai.zip",
);

assert.equal(plan({ ambiguousRelease: true }).reason, "ambiguous_release_state");

assert.match(plan({ observationError: "api_error" }).reason, /^observation_failed:/u);

assert.equal(plan({ attestationStatus: "error" }).reason, "attestation_observation_failed");

assert.equal(plan({ release: { ...release(), draft: null } }).reason, "unknown_release_state");

const retryableUpload = plan({
  tagCommit: releaseSha,
  release: release({ draft: false, openai: "missing", portable: "exact" }),
  attestationStatus: "valid",
});

assert.deepEqual(retryableUpload.operations, [{ type: "upload_asset", name: "openai.zip" }]);

const concurrentUpload = plan({
  tagCommit: releaseSha,
  release: release({ draft: false }),
  attestationStatus: "valid",
});

assert.equal(concurrentUpload.status, "satisfied", "a compatible upload race must converge");

const conflictingUpload = plan({
  tagCommit: releaseSha,
  release: release({ draft: false, openai: "conflict", portable: "exact" }),
  attestationStatus: "valid",
});

assert.equal(conflictingUpload.status, "blocked", "a conflicting upload race must fail closed");
