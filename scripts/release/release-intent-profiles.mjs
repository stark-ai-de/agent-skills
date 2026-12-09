import { isDeepStrictEqual } from "node:util";

import { isVersionIncrease } from "./release-intent-versions.mjs";

const openAiProfiles = (descriptor) => descriptor?.openai?.profiles ?? {};

export const isOpenAiProfileOnlyChange = (base, current) => {
  if (![base, current].every(Boolean)) {
    return false;
  }

  const onlyProfilesChanged = [
    isDeepStrictEqual(base.skills, current.skills),
    !isDeepStrictEqual(base.openai?.profiles, current.openai?.profiles),
  ];

  if (!onlyProfilesChanged.every(Boolean)) {
    return false;
  }

  const normalized = structuredClone(current);
  const { openai, outputs } = base;

  normalized.openai = { ...normalized.openai, profiles: openai?.profiles };
  normalized.outputs = { ...normalized.outputs, openaiArchive: outputs?.openaiArchive };

  return isDeepStrictEqual(normalized, base);
};

const checkProfileVersion = (profileId, previousVersion, nextVersion, { errors, reasons }) => {
  if (isVersionIncrease(previousVersion, nextVersion)) {
    reasons.push(
      `OpenAI profile ${profileId} version changed from ${previousVersion} to ${nextVersion}`,
    );

    return;
  }

  errors.push(
    `OpenAI profile ${profileId} version must increase from ${previousVersion ?? "(missing)"} to a higher semver for profile changes; got ${nextVersion ?? "(missing)"}`,
  );
};

export const validateOpenAiProfileVersions = (base, current, findings) => {
  const baseProfiles = openAiProfiles(base);
  const currentProfiles = openAiProfiles(current);

  for (const profileId of new Set([
    ...Object.keys(baseProfiles),
    ...Object.keys(currentProfiles),
  ])) {
    const previous = baseProfiles[profileId];
    const next = currentProfiles[profileId];

    if (!previous || !next) {
      findings.errors.push(
        `${profileId}: OpenAI profile additions and removals require explicit release review`,
      );
      continue;
    }

    if (!isDeepStrictEqual(previous, next)) {
      checkProfileVersion(
        profileId,
        previous.version ?? base.version,
        next.version ?? current.version,
        findings,
      );
    }
  }
};
