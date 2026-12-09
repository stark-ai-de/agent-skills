import compare from "semver/functions/compare.js";
import valid from "semver/functions/valid.js";
import { automatedReleaseVersionSupported } from "../lib/release-please-version.mjs";

const stableReleaseVersion = function stableReleaseVersion(tag) {
  if (!/^v\d+\.\d+\.\d+$/u.test(tag ?? "")) {
    return null;
  }

  const version = tag.slice(1);

  return automatedReleaseVersionSupported(version) ? version : null;
};

export const selectPreviousPluginRelease = function selectPreviousPluginRelease(
  releases,
  currentReleaseVersion,
) {
  const eligible = (Array.isArray(releases) ? releases : [])
    .filter(
      (release) =>
        release?.draft !== true &&
        release?.prerelease !== true &&
        stableReleaseVersion(release?.tag_name) &&
        compare(release.tag_name.slice(1), currentReleaseVersion) < 0,
    )
    .toSorted((left, right) => compare(right.tag_name.slice(1), left.tag_name.slice(1)));

  return eligible[0] ?? null;
};

const matchesProfile = (subject, legacyPluginId, pluginId) => {
  const primary = subject.openaiProfile ?? { pluginId: legacyPluginId };

  return primary.pluginId === pluginId || subject.openaiSkillsOnlyProfile?.pluginId === pluginId;
};

export const previousReleaseForIdentity = function previousReleaseForIdentity({
  releases,
  currentReleaseVersion,
  pluginId,
  legacyPluginId,
  readValidatedSubject,
}) {
  const remaining = [...releases];

  while (true) {
    const previousRelease = selectPreviousPluginRelease(remaining, currentReleaseVersion);

    if (!previousRelease) {
      return { previousRelease: null, previousSubject: null };
    }

    const previousSubject = readValidatedSubject(previousRelease);

    if (
      !previousSubject ||
      !valid(previousSubject.openaiProfile?.version ?? previousSubject.pluginVersion)
    ) {
      throw new Error(`Invalid historical subject for ${previousRelease.tag_name}`);
    }

    if (matchesProfile(previousSubject, legacyPluginId, pluginId)) {
      return { previousRelease, previousSubject };
    }

    remaining.splice(remaining.indexOf(previousRelease), 1);
  }
};
