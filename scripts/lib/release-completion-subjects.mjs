import { isMultiProfileReleaseTag } from "./release-assets.mjs";

const SHA256_PATTERN = /^[a-f0-9]{64}$/u;

const matchesProfile = (actual, expected) =>
  Object.entries(expected).every(([key, value]) => actual?.[key] === value);

export const validateProfileSubjects = (subject, tag, failure) => {
  if (!isMultiProfileReleaseTag(tag)) {
    return null;
  }

  const profiles = [
    [
      subject.openaiProfile,
      {
        profile: "new-remote",
        pluginId: "stark-ai-developer-tools",
        transport: "http",
        listingUrl: "https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8",
      },
    ],
    [
      subject.openaiSkillsOnlyProfile,
      {
        profile: "existing-skills-only",
        pluginId: "stark-ai-developer",
        transport: "none",
        listingUrl: "https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
        version: subject.pluginVersion,
      },
    ],
  ];

  if (
    subject.schemaVersion !== 2 ||
    !profiles.every(([actual, expected]) => matchesProfile(actual, expected))
  ) {
    return failure(
      "release_subject_identity_mismatch",
      "both expected OpenAI profile identities and targets are required",
    );
  }

  return null;
};

const releaseAssetMap = function releaseAssetMap(release) {
  return new Map(
    (Array.isArray(release?.assets) ? release.assets : []).map((asset) => [asset?.name, asset]),
  );
};

const validSubjectAsset = (entry, name) =>
  entry.name === name &&
  SHA256_PATTERN.test(entry.sha256 ?? "") &&
  Number.isInteger(entry.bytes) &&
  entry.bytes >= 1;

const observedDigest = (asset) =>
  /^sha256:(?<sha256>[a-f0-9]{64})$/u.exec(asset?.digest ?? "")?.groups.sha256 ??
  asset?.observed_sha256;

const verifyAsset = ({ asset, assetName, expectedSubject }, failure) => {
  const entry = expectedSubject ?? {};

  if (!validSubjectAsset(entry, assetName)) {
    return failure(
      "release_subject_asset_invalid",
      `release-subject.json has no valid ${assetName} identity`,
    );
  }

  if (asset?.size !== entry.bytes) {
    return failure("release_asset_size_mismatch", `${assetName} size does not match the subject`);
  }

  const digest = observedDigest(asset);

  if (digest !== entry.sha256) {
    return failure(
      "release_asset_digest_mismatch",
      `${assetName} SHA-256 does not match release-subject.json`,
    );
  }

  return null;
};

export const verifySubjectAssets = (release, subject, tag, failure) => {
  const assets = releaseAssetMap(release);
  const hashes = {};

  const subjectNames = isMultiProfileReleaseTag(tag)
    ? [
        ["openaiSkillsOnly", "openai-skills-only.zip"],
        ["openai", "openai-tools.zip"],
        ["portable", "portable.zip"],
      ]
    : [
        ["openai", "openai.zip"],
        ["portable", "portable.zip"],
      ];

  for (const [subjectKey, assetName] of subjectNames) {
    const expectedSubject = subject.subjects?.[subjectKey];

    const error = verifyAsset(
      { asset: assets.get(assetName), assetName, expectedSubject },
      failure,
    );

    if (error) {
      return { error };
    }

    hashes[assetName] = expectedSubject.sha256;
  }

  return { hashes };
};

export const checkAssetSet = (release, tag, required, failure) => {
  const assetNames = (Array.isArray(release.assets) ? release.assets : [])
    .values()
    .map((asset) => asset?.name)
    .filter(Boolean)
    .toArray()
    .toSorted();

  if (JSON.stringify(assetNames) !== JSON.stringify(required)) {
    return failure(
      "release_asset_set_mismatch",
      `${tag} must contain exactly ${required.join(", ")}`,
      { assetNames },
    );
  }

  return null;
};
