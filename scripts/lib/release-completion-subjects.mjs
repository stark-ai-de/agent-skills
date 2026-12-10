import { isMultiProfileReleaseTag } from "./release-assets.mjs";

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
    ![2, 3].includes(subject.schemaVersion) ||
    !profiles.every(([actual, expected]) => matchesProfile(actual, expected))
  ) {
    return failure(
      "release_subject_identity_mismatch",
      "both expected OpenAI profile identities and targets are required",
    );
  }

  return null;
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
