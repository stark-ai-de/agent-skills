const SHA256_HEX = /^[0-9a-f]{64}$/u;
const isText = (value) => Object(value) !== value && String(value) === value;

export const blocked = function blocked(reason, releasePublished = false) {
  return {
    status: "blocked",
    reason,
    operations: [],
    requiresAttestation: false,
    attestationVerificationRequired: false,
    releasePublished,
  };
};

export const latestReleaseMatches = function latestReleaseMatches(release, latestRelease) {
  return Boolean(
    release?.id && latestRelease?.id === release.id && latestRelease?.tagName === release.tagName,
  );
};

export const assetState = function assetState(release, name) {
  return release?.assets?.[name]?.status ?? "missing";
};

export const expectedReleaseMetadataIsValid = function expectedReleaseMetadataIsValid(
  tag,
  expectedRelease,
) {
  return Boolean(
    expectedRelease &&
    expectedRelease.title === tag &&
    SHA256_HEX.test(expectedRelease.bodySha256 ?? "") &&
    expectedRelease.prerelease === false,
  );
};

export const releaseMetadataState = function releaseMetadataState(release, expectedRelease) {
  if (!release) {
    return "missing";
  }

  if (
    !isText(release.title) ||
    !SHA256_HEX.test(release.bodySha256 ?? "") ||
    ![true, false].includes(release.prerelease)
  ) {
    return "unknown";
  }

  const metadataFields = ["title", "bodySha256", "prerelease"];

  return metadataFields.every((field) => release[field] === expectedRelease[field])
    ? "exact"
    : "conflict";
};
