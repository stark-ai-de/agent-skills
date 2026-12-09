import { isDeepStrictEqual } from "node:util";

const semverPattern = /^\d+\.\d+\.\d+$/u;
const profiles = (source) => source?.openai?.profiles ?? {};

export const compareSemver = (left, right) => {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);

  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] - rightParts[index];
    }
  }

  return 0;
};

const versionIncreased = (previous, next) =>
  Boolean(
    previous &&
    next &&
    semverPattern.test(previous) &&
    semverPattern.test(next) &&
    compareSemver(next, previous) > 0,
  );

const recordProfileVersion = ({ profileId, previous, next, base, current, errors, reasons }) => {
  const previousVersion = previous.version ?? base.version;
  const nextVersion = next.version ?? current.version;

  if (versionIncreased(previousVersion, nextVersion)) {
    reasons.push(
      `OpenAI profile ${profileId} version changed from ${previousVersion} to ${nextVersion}`,
    );
  } else {
    errors.push(
      `OpenAI profile ${profileId} version must increase from ${previousVersion ?? "(missing)"} to a higher semver for profile or bundled skill changes; got ${nextVersion ?? "(missing)"}`,
    );
  }
};

const profileChanged = (previous, next, sharedPayloadChanged) =>
  sharedPayloadChanged || !isDeepStrictEqual(previous, next);

export const validateOpenAiProfileVersions = (
  base,
  current,
  { bundledChanged, errors, reasons },
) => {
  const previousProfiles = profiles(base);
  const currentProfiles = profiles(current);
  const releaseProfiles = new Set(current?.openai?.releaseProfiles);

  for (const profileId of new Set([
    ...Object.keys(previousProfiles),
    ...Object.keys(currentProfiles),
  ])) {
    const previous = previousProfiles[profileId];
    const next = currentProfiles[profileId];

    if (!previous || !next) {
      errors.push(
        `${profileId}: OpenAI profile additions and removals require explicit release review`,
      );
      continue;
    }

    const sharedPayloadChanged = bundledChanged && releaseProfiles.has(profileId);

    if (profileChanged(previous, next, sharedPayloadChanged)) {
      recordProfileVersion({ profileId, previous, next, base, current, errors, reasons });
    }
  }
};

export const hasBundledSkillImpact = (files, base, current) => {
  if (!isDeepStrictEqual(base?.skills, current?.skills)) {
    return true;
  }

  const roots = (current?.skills ?? []).map((skill) => skill?.source).filter(Boolean);

  return files.some((file) =>
    roots.some((source) => file === source || file.startsWith(`${source}/`)),
  );
};
