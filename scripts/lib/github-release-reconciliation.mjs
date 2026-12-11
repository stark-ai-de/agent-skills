import { automatedReleaseVersionSupported } from "./release-please-version.mjs";
import { releaseAssetNamesForTag } from "./release-assets.mjs";

import { releaseMetadataState } from "./github-release-plan-state.mjs";
import { checkRequiredAssets, planDraftRelease } from "./github-release-plan-draft.mjs";
import { planPublishedRelease } from "./github-release-plan-published.mjs";
import {
  runReleaseTransitions,
  validateApplyOptions,
} from "./github-release-apply-transitions.mjs";
import { checkPlanInput, checkPlanMetadata } from "./github-release-plan-input.mjs";

export const releaseMutationAllowed = function releaseMutationAllowed(tag) {
  const match = /^v(?<version>\d+\.\d+\.\d+)$/u.exec(tag ?? "");

  return match ? automatedReleaseVersionSupported(match.groups.version) : false;
};

export const resolveTagCommit = function resolveTagCommit(initialObject, readTagObject) {
  let object = initialObject;

  for (let depth = 0; depth < 8; depth += 1) {
    const { type, sha } = object ?? {};

    if (!/^[0-9a-f]{40}$/u.test(sha ?? "")) {
      throw new Error("Release tag does not resolve to a commit");
    }

    if (type === "commit") {
      return sha;
    }

    if (type !== "tag") {
      throw new Error("Release tag does not resolve to a commit");
    }

    object = readTagObject(sha);
  }

  throw new Error("Release tag indirection exceeds the supported depth");
};

const planObservedRelease = ({
  tag,
  release,
  expectedRelease,
  requiredAssetNames,
  tagCommit,
  latestRelease,
  attestationStatus,
  postReleaseEvidenceDispatched,
}) => {
  const releasePublished = Boolean(release && !release.draft);
  const metadataState = releaseMetadataState(release, expectedRelease);

  const metadataError = checkPlanMetadata(metadataState, releasePublished);

  if (metadataError) {
    return metadataError;
  }

  const assets = checkRequiredAssets({ tag, requiredAssetNames, release, releasePublished });

  if (assets.error) {
    return assets.error;
  }

  const { missingAssets } = assets;

  if (releasePublished) {
    return planPublishedRelease({
      tagCommit,
      release,
      latestRelease,
      missingAssets,
      attestationStatus,
      requiredAssetNames,
      postReleaseEvidenceDispatched,
    });
  }

  return planDraftRelease({ release, tagCommit, metadataState, missingAssets, attestationStatus });
};

const defaultTagAnnotation = (commit) => (commit ? null : false);

const planDefaults = (
  tag,
  { requiredAssetNames = releaseAssetNamesForTag(tag), postReleaseEvidenceDispatched = false },
) => ({ requiredAssetNames, postReleaseEvidenceDispatched });

export const planReleaseReconciliation = function planReleaseReconciliation({
  tag,
  releaseSha,
  expectedRelease,
  tagCommit = null,
  tagAnnotated = defaultTagAnnotation(tagCommit),
  release = null,
  attestationStatus,
  observationError = null,
  ambiguousRelease = false,
  latestRelease = null,
  ...options
}) {
  const { requiredAssetNames, postReleaseEvidenceDispatched } = planDefaults(tag, options);

  const invalid = checkPlanInput({
    tag,
    releaseSha,
    expectedRelease,
    observationError,
    ambiguousRelease,
    release,
    attestationStatus,
    tagCommit,
    tagAnnotated,
    postReleaseEvidenceDispatched,
  });

  if (invalid) {
    return invalid;
  }

  return planObservedRelease({
    tag,
    release,
    expectedRelease,
    requiredAssetNames,
    tagCommit,
    latestRelease,
    attestationStatus,
    postReleaseEvidenceDispatched,
  });
};

class ReleaseReconciliationError extends Error {
  constructor(message, { postReleaseDispatchRequired = false, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "ReleaseReconciliationError";
    this.postReleaseDispatchRequired = postReleaseDispatchRequired;
  }
}

const reconciliationError = function reconciliationError(error, postReleaseDispatchRequired) {
  if (error instanceof ReleaseReconciliationError) {
    error.postReleaseDispatchRequired ||= postReleaseDispatchRequired;

    return error;
  }

  return new ReleaseReconciliationError(error instanceof Error ? error.message : String(error), {
    postReleaseDispatchRequired,
    cause: error instanceof Error ? error : undefined,
  });
};

export const applyReleaseReconciliation = function applyReleaseReconciliation({
  tag,
  releaseSha,
  expectedRelease,
  observe,
  execute,
  maxTransitions = 12,
  maxObservationRetries = 5,
  waitBeforeObserve = () => {
    // Synchronous observers retry immediately unless the caller supplies a delay.
  },
}) {
  const dispatch = { required: false };

  try {
    validateApplyOptions({
      observe,
      execute,
      maxTransitions,
      maxObservationRetries,
      waitBeforeObserve,
    });

    return runReleaseTransitions({
      observe,
      execute,
      maxTransitions,
      maxObservationRetries,
      waitBeforeObserve,
      planFor: (observation) =>
        planReleaseReconciliation({ tag, releaseSha, expectedRelease, ...observation }),
      dispatch,
    });
  } catch (error) {
    throw reconciliationError(error, dispatch.required);
  }
};
