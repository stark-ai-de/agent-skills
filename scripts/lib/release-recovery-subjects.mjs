import { isMultiProfileReleaseTag } from "./release-assets.mjs";

const archiveIdentity = (archive) => {
  const { name, sha256, bytes } = archive ?? {};

  return { name, sha256, bytes };
};

const comparableArchives = (archives, schemaVersion) => {
  const { openai, openaiSkillsOnly, portable } = archives ?? {};

  return {
    openai: archiveIdentity(openai),
    ...(schemaVersion === 2 && { openaiSkillsOnly }),
    portable: archiveIdentity(portable),
  };
};

const comparable = (document) => ({
  schemaVersion: document.schemaVersion,
  status: document.status,
  sourceState: document.sourceRevision?.state,
  sourceTag: document.sourceRevision?.tag,
  releaseVersion: document.releaseVersion,
  pluginVersion: document.pluginVersion,
  archiveProfile: document.archiveProfile,
  ...(document.schemaVersion === 2 && {
    openaiProfile: document.openaiProfile,
    openaiSkillsOnlyProfile: document.openaiSkillsOnlyProfile,
  }),
  subjects: comparableArchives(document.subjects, document.schemaVersion),
  differences: Array.isArray(document.differences) ? [...document.differences] : null,
});

const checkRecoveryProfiles = (origin, candidate, errors) => {
  const expectedLegacy = {
    schemaVersion: 1,
    openaiName: "openai.zip",
    profileKeys: ["openai", "portable"],
  };

  const expectedMultiProfile = {
    schemaVersion: 2,
    openaiName: "openai-tools.zip",
    profileKeys: ["openai", "openaiSkillsOnly", "portable"],
  };

  const expected = isMultiProfileReleaseTag(`v${origin.releaseVersion}`)
    ? expectedMultiProfile
    : expectedLegacy;

  for (const [label, document] of [
    ["origin", origin],
    ["replacement", candidate],
  ]) {
    if (document.schemaVersion !== expected.schemaVersion) {
      errors.push(`${label} subject schema does not match release tag profile`);
    }

    if (archiveIdentity(document.subjects?.openai).name !== expected.openaiName) {
      errors.push(`${label} OpenAI subject name does not match release tag profile`);
    }

    const keys = Object.keys(document.subjects ?? {}).toSorted();

    if (JSON.stringify(keys) !== JSON.stringify([...expected.profileKeys].toSorted())) {
      errors.push(`${label} subject membership does not match release tag profile`);
    }
  }
};

export const releaseRecoverySubjectErrors = function releaseRecoverySubjectErrors(
  origin,
  candidate,
) {
  const errors = [];

  if (!origin || !candidate) {
    return ["both recovery subject documents are required"];
  }

  const originComparable = comparable(origin);
  const candidateComparable = comparable(candidate);

  if (JSON.stringify(originComparable) !== JSON.stringify(candidateComparable)) {
    errors.push("origin and replacement release subjects are not payload-equivalent");
  }

  if (
    origin.sourceRevision?.tag !== "manual-review-required" ||
    candidate.sourceRevision?.tag !== "manual-review-required"
  ) {
    errors.push("pre-publication recovery subjects must retain the untagged validation marker");
  }

  checkRecoveryProfiles(origin, candidate, errors);

  return errors;
};
