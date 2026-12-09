import { isReleaseEvidenceString } from "./release-validation-runs.mjs";

export const RELEASE_SUBJECT_FILE = "release-subject.json";

export const HISTORICAL_RELEASES = Object.freeze({
  "v0.19.1": "35101f206b2416b2ac5a5fb7205fdd65c3f843b1",
});

export const isSha256 = (value) => isReleaseEvidenceString(value) && /^[a-f0-9]{64}$/u.test(value);

const archiveSubjects = ({ openai, skillsOnly, portable, multiProfile }) => ({
  openai: {
    name: multiProfile ? "openai-tools.zip" : "openai.zip",
    sha256: openai.sha256,
    bytes: openai.bytes,
  },
  ...(multiProfile && {
    openaiSkillsOnly: {
      name: "openai-skills-only.zip",
      sha256: skillsOnly.sha256,
      bytes: skillsOnly.bytes,
    },
  }),
  portable: { name: "portable.zip", sha256: portable.sha256, bytes: portable.bytes },
});

export const createReleaseSubject = function createReleaseSubject({
  status,
  sourceRevision,
  releaseVersion,
  pluginVersion,
  archiveProfile,
  openaiProfile,
  skillsOnlyProfile,
  openai,
  skillsOnly,
  portable,
  differences = [],
}) {
  const multiProfile = Boolean(skillsOnly || skillsOnlyProfile);

  if (multiProfile && ![skillsOnly, skillsOnlyProfile, openaiProfile].every(Boolean)) {
    throw new Error("both OpenAI profiles and archive subjects are required");
  }

  return {
    schemaVersion: multiProfile ? 2 : 1,
    status,
    sourceRevision: {
      commit: sourceRevision.commit,
      tag: sourceRevision.tag,
      state: sourceRevision.state,
    },
    releaseVersion,
    pluginVersion,
    archiveProfile,
    ...(openaiProfile && { openaiProfile }),
    ...(skillsOnlyProfile && { openaiSkillsOnlyProfile: skillsOnlyProfile }),
    subjects: archiveSubjects({ openai, skillsOnly, portable, multiProfile }),
    differences: [...differences],
  };
};

const legacyRevision = ({ sourceCommit, sourceState, tag }, releaseTag) => ({
  commit: sourceCommit,
  tag: tag ?? releaseTag ?? "manual-review-required",
  state: sourceState ?? "unknown",
});

const releaseArchives = ({ openai, openaiSkillsOnly, portable }) => ({
  openai,
  skillsOnly: openaiSkillsOnly,
  portable,
});

const assertCompleteProfiles = (schemaVersion, openaiSkillsOnlyProfile, subjects) => {
  if (schemaVersion === 2 && !(openaiSkillsOnlyProfile && subjects?.openaiSkillsOnly)) {
    throw new Error("multi-profile release subject is incomplete");
  }
};

export const normalizeReleaseSubject = function normalizeReleaseSubject(
  report,
  { releaseTag } = {},
) {
  const {
    schemaVersion,
    openaiSkillsOnlyProfile,
    openaiProfile,
    status,
    pluginVersion,
    archiveProfile,
    sourceCommit,
    sourceState,
    differences,
    sourceRevision,
    releaseVersion,
    releaseTag: tag,
    openai,
    portable,
    subjects,
  } = report ?? {};

  assertCompleteProfiles(schemaVersion, openaiSkillsOnlyProfile, subjects);

  return createReleaseSubject({
    status,
    sourceRevision:
      sourceRevision ?? legacyRevision({ sourceCommit, sourceState, tag }, releaseTag),
    releaseVersion: releaseVersion ?? pluginVersion,
    pluginVersion,
    archiveProfile,
    openaiProfile,
    skillsOnlyProfile: openaiSkillsOnlyProfile,
    ...releaseArchives(subjects ?? { openai, portable }),
    differences: differences ?? [],
  });
};
