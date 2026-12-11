const SHA256 = /^[a-f0-9]{64}$/u;
const failure = (reason, message) => ({ status: "failure", reason, message });

const subjectValid = (subject, name) =>
  subject?.name === name &&
  SHA256.test(subject.sha256) &&
  Number.isInteger(subject.bytes) &&
  subject.bytes > 0;

const verifyAsset = (asset, subject, name) => {
  if (!subjectValid(subject, name)) {
    return failure(
      "release_subject_asset_invalid",
      `release-subject.json has no valid ${name} identity`,
    );
  }

  if (!asset || asset.size !== subject.bytes) {
    return failure("release_asset_size_mismatch", `${name} size does not match the subject`);
  }

  const digest =
    /^sha256:(?<hash>[a-f0-9]{64})$/u.exec(String(asset.digest))?.groups?.hash ??
    asset.observed_sha256;

  if (digest !== subject.sha256) {
    return failure(
      "release_asset_digest_mismatch",
      `${name} SHA-256 does not match release-subject.json`,
    );
  }

  return null;
};

export const validateReleaseAssetHashes = (release, subject, requiredNames) => {
  const hashes = {};
  const declared = Object.values(subject.subjects ?? {});

  for (const name of requiredNames) {
    if (!name.endsWith(".zip")) {
      continue;
    }

    const record = declared.find((candidate) => candidate.name === name);
    const asset = release.assets.find((candidate) => candidate.name === name);
    const error = verifyAsset(asset, record, name);

    if (error) {
      return error;
    }

    hashes[name] = record.sha256;
  }

  return hashes;
};
