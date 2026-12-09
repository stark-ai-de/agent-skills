import { planReleaseReconciliation } from "../lib/github-release-reconciliation.mjs";

export const tag = "v0.21.0";
export const releaseSha = "a".repeat(40);

export const expectedRelease = {
  title: tag,
  bodySha256: "c".repeat(64),
  prerelease: false,
};

const assets = (openai = "exact", portable = "exact", subject = "exact") => ({
  "openai.zip": { status: openai },
  "portable.zip": { status: portable },
  "release-subject.json": { status: subject },
});

const releaseMetadata = ({
  title = expectedRelease.title,
  bodySha256 = expectedRelease.bodySha256,
  prerelease = expectedRelease.prerelease,
} = {}) => ({ title, bodySha256, prerelease });

export const release = (overrides = {}) => {
  const {
    draft = true,
    immutable = false,
    openai,
    portable,
    subject,
    metadataAssetAddedAfterPublication = false,
    zipAssetsCreatedBeforePublication = false,
    unexpectedAssetNames = [],
  } = overrides;

  return {
    id: 42,
    tagName: tag,
    ...releaseMetadata(overrides),
    draft,
    immutable,
    stateChangedAt: "2026-08-26T12:00:00.000Z",
    assets: assets(openai, portable, subject),
    metadataAssetAddedAfterPublication,
    zipAssetsCreatedBeforePublication,
    unexpectedAssetNames,
  };
};

export const plan = (overrides = {}) => {
  const releaseValue = Object.hasOwn(overrides, "release") ? overrides.release : null;
  const normalizedOverrides = { ...overrides };

  if (normalizedOverrides.tagCommit && !Object.hasOwn(normalizedOverrides, "tagAnnotated")) {
    normalizedOverrides.tagAnnotated = true;
  }

  return planReleaseReconciliation({
    tag,
    releaseSha,
    expectedRelease,
    tagCommit: null,
    release: null,
    attestationStatus: "missing",
    latestRelease:
      releaseValue && releaseValue.draft === false
        ? { id: releaseValue.id, tagName: releaseValue.tagName }
        : null,
    ...normalizedOverrides,
  });
};
