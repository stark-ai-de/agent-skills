import compare from "semver/functions/compare.js";
import valid from "semver/functions/valid.js";

const selectProfile = (subject, profileId) => {
  const multiple = subject.schemaVersion === 2;

  if (multiple && !["existing-skills-only", "new-remote"].includes(profileId)) {
    throw new Error("A multi-profile handoff requires an explicit selected profile");
  }

  const archives = subject.subjects ?? {};

  if (multiple && profileId === "existing-skills-only") {
    return {
      selected: subject.openaiSkillsOnlyProfile,
      selectedArchive: archives.openaiSkillsOnly,
    };
  }

  return { selected: subject.openaiProfile, selectedArchive: archives.openai };
};

const currentHandoff = ({ listing, subject, profileId }) => {
  const { selected, selectedArchive } = selectProfile(subject, profileId);
  const plugin = listing.plugin ?? {};
  const currentVersion = selected?.version ?? subject.pluginVersion;
  const currentName = selected?.pluginId ?? plugin.name;

  if (
    ![
      [plugin.version, currentVersion],
      [plugin.name, currentName],
    ].every(([actual, expected]) => actual === expected)
  ) {
    throw new Error("release subject pluginVersion does not match listing.plugin.version");
  }

  if (!valid(plugin.version)) {
    throw new Error("listing.plugin.version is invalid");
  }

  return { currentVersion, currentName, selectedArchive };
};

const readPreviousVersion = (listing, subject, currentName) => {
  if (!subject) {
    return null;
  }

  const primary = subject.openaiProfile ?? {
    pluginId: listing.canonicalPluginName ?? listing.plugin.name,
    version: subject.pluginVersion,
  };

  const profiles = [primary];

  if (subject.openaiSkillsOnlyProfile) {
    profiles.push(subject.openaiSkillsOnlyProfile);
  }

  return profiles.find((profile) => profile.pluginId === currentName)?.version ?? null;
};

const previousHandoffVersion = (
  { listing, previousRelease, previousSubject },
  currentName,
  currentVersion,
) => {
  if (previousRelease && !previousSubject) {
    throw new Error(`Previous release ${previousRelease.tag_name} is missing release-subject.json`);
  }

  const previousVersion = readPreviousVersion(listing, previousSubject, currentName);

  if (previousVersion && !valid(previousVersion)) {
    throw new Error(`Previous release ${previousRelease.tag_name} has an invalid pluginVersion`);
  }

  if (previousVersion && compare(currentVersion, previousVersion) < 0) {
    throw new Error(`Plugin version decreased from ${previousVersion} to ${currentVersion}`);
  }

  return previousVersion;
};

export const selectHandoffVersions = (context) => {
  const { currentVersion, currentName, selectedArchive } = currentHandoff(context);
  const previousVersion = previousHandoffVersion(context, currentName, currentVersion);

  return { currentVersion, previousVersion, selectedArchive };
};
