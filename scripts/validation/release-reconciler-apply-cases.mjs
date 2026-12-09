import assert from "node:assert/strict";
import { applyReleaseReconciliation } from "../lib/github-release-reconciliation.mjs";
import { expectedRelease, release, releaseSha, tag } from "./release-reconciler-fixtures.mjs";
import { applySequence } from "./release-reconciler-apply-fixture.mjs";

const validObservation = (overrides = {}) => {
  const releaseValue = Object.hasOwn(overrides, "release") ? overrides.release : null;

  const observation = {
    tagCommit: null,
    release: null,
    attestationStatus: "valid",
    latestRelease:
      releaseValue && releaseValue.draft === false
        ? { id: releaseValue.id, tagName: releaseValue.tagName }
        : null,
    ...overrides,
  };

  if (observation.tagCommit && !Object.hasOwn(overrides, "tagAnnotated")) {
    observation.tagAnnotated = true;
  }

  return observation;
};

const freshApply = applySequence([
  validObservation(),
  validObservation({ tagCommit: releaseSha }),
  validObservation({ tagCommit: releaseSha, release: release({ openai: "missing" }) }),
  validObservation({ tagCommit: releaseSha, release: release({ portable: "missing" }) }),
  validObservation({ tagCommit: releaseSha, release: release({ subject: "missing" }) }),
  validObservation({ tagCommit: releaseSha, release: release() }),
  validObservation({ tagCommit: releaseSha, release: release({ draft: false }) }),
]);

assert.deepEqual(
  freshApply.executed.map((operation) => operation.type),
  ["create_tag", "create_draft", "upload_asset", "upload_asset", "upload_asset", "publish_draft"],
);

assert.equal(freshApply.result.status, "satisfied");

assert.equal(freshApply.result.postReleaseDispatchRequired, true);

assert.equal(freshApply.remaining.length, 0);

const metadataRepairApply = applySequence([
  validObservation({
    tagCommit: releaseSha,
    release: release({ title: "stale title" }),
  }),
  validObservation({ tagCommit: releaseSha, release: release() }),
  validObservation({ tagCommit: releaseSha, release: release({ draft: false }) }),
]);

assert.deepEqual(
  metadataRepairApply.executed.map((operation) => operation.type),
  ["update_draft_metadata", "publish_draft"],
);

assert.equal(metadataRepairApply.result.postReleaseDispatchRequired, true);

const observationRetryWaits = [];

const eventuallyVisibleDraft = applySequence(
  [
    validObservation({ tagCommit: releaseSha }),
    validObservation({ tagCommit: releaseSha }),
    validObservation({ tagCommit: releaseSha, release: release() }),
    validObservation({ tagCommit: releaseSha, release: release({ draft: false }) }),
  ],
  {
    maxObservationRetries: 2,
    waitBeforeObserve: (retry, operation) =>
      observationRetryWaits.push({ retry, operation: operation.type }),
  },
);

assert.deepEqual(
  eventuallyVisibleDraft.executed.map((operation) => operation.type),
  ["create_draft", "publish_draft"],
  "a stale post-create observation must not repeat the draft creation",
);

assert.deepEqual(observationRetryWaits, [{ retry: 1, operation: "create_draft" }]);

assert.equal(eventuallyVisibleDraft.result.status, "satisfied");

const jsonRepairWithoutAttestationApply = applySequence([
  validObservation({
    tagCommit: releaseSha,
    release: release({
      draft: false,
      subject: "missing",
      zipAssetsCreatedBeforePublication: true,
    }),
    attestationStatus: "missing",
  }),
  validObservation({
    tagCommit: releaseSha,
    release: release({
      draft: false,
      metadataAssetAddedAfterPublication: true,
      zipAssetsCreatedBeforePublication: true,
    }),
    attestationStatus: "missing",
  }),
]);

assert.deepEqual(jsonRepairWithoutAttestationApply.executed, [
  { type: "upload_asset", name: "release-subject.json" },
]);

assert.equal(jsonRepairWithoutAttestationApply.result.status, "satisfied");

assert.equal(jsonRepairWithoutAttestationApply.result.postReleaseDispatchRequired, true);

const persistentObservation = {
  tagCommit: releaseSha,
  tagAnnotated: true,
  release: release({ draft: false, openai: "missing" }),
  attestationStatus: "valid",
  latestRelease: { id: 42, tagName: tag },
};

const persistentWaits = [];
let persistentFailure;

try {
  applySequence(
    [persistentObservation, persistentObservation, persistentObservation, persistentObservation],
    {
      failOperations: [0],
      maxObservationRetries: 2,
      waitBeforeObserve: (retry) => persistentWaits.push(retry),
    },
  );
} catch (error) {
  persistentFailure = error;
}

assert.match(persistentFailure?.message ?? "", /safely incomplete.*simulated mutation race/u);

assert.deepEqual(persistentWaits, [1, 2]);

const concurrentRepair = applySequence(
  [
    {
      tagCommit: releaseSha,
      tagAnnotated: true,
      release: release({ draft: false, openai: "missing" }),
      attestationStatus: "valid",
      latestRelease: { id: 42, tagName: tag },
    },
    {
      tagCommit: releaseSha,
      tagAnnotated: true,
      release: release({ draft: false }),
      attestationStatus: "valid",
      latestRelease: { id: 42, tagName: tag },
    },
  ],
  { failOperations: [0] },
);

assert.equal(concurrentRepair.result.status, "satisfied");

assert.equal(
  concurrentRepair.result.postReleaseDispatchRequired,
  true,
  "a compatible published-release repair race still requires fresh post-release evidence",
);

assert.throws(
  () =>
    applySequence(
      [
        validObservation({
          tagCommit: releaseSha,
          release: release({ portable: "missing" }),
        }),
        validObservation({
          tagCommit: releaseSha,
          release: release({ portable: "conflict" }),
        }),
      ],
      { failOperations: [0] },
    ),
  /Reconciliation conflict after upload_asset: release_asset_conflict:portable\.zip/u,
  "a conflicting upload race must block after fresh observation",
);

let repairConflict;

try {
  applySequence(
    [
      validObservation({
        tagCommit: releaseSha,
        release: release({
          draft: false,
          subject: "missing",
          zipAssetsCreatedBeforePublication: true,
        }),
        attestationStatus: "missing",
      }),
      validObservation({
        tagCommit: releaseSha,
        release: release({
          draft: false,
          subject: "conflict",
          zipAssetsCreatedBeforePublication: true,
        }),
        attestationStatus: "missing",
      }),
    ],
    { failOperations: [0] },
  );
} catch (error) {
  repairConflict = error;
}

assert.match(repairConflict?.message ?? "", /Reconciliation conflict after upload_asset/u);

assert.equal(
  repairConflict?.postReleaseDispatchRequired,
  true,
  "a blocked observation after a published repair must retain the evidence-dispatch marker",
);

let observationFailure;
let observationCount = 0;

try {
  applyReleaseReconciliation({
    tag,
    releaseSha,
    expectedRelease,
    observe: () => {
      observationCount += 1;

      if (observationCount === 1) {
        return validObservation({
          tagCommit: releaseSha,
          release: release({ draft: false, openai: "missing" }),
        });
      }

      throw new Error("simulated observation failure");
    },
    execute: () => undefined,
  });
} catch (error) {
  observationFailure = error;
}

assert.match(observationFailure?.message ?? "", /simulated observation failure/u);

assert.equal(
  observationFailure?.postReleaseDispatchRequired,
  true,
  "an observation failure after a published mutation must retain the evidence-dispatch marker",
);

assert.throws(
  () =>
    applyReleaseReconciliation({
      tag,
      releaseSha,
      expectedRelease,
      observe: () => ({
        tagCommit: null,
        release: null,
        attestationStatus: "missing",
      }),
      execute: () => assert.fail("apply must not mutate before attestations exist"),
    }),
  /attestations must exist before apply mode mutates remote state/u,
);
