import { compareSemver } from "../lib/release-profile-impact.mjs";
import { readGitFile, readTargetFile } from "./release-intent-inputs.mjs";

const semverPattern = /^\d+\.\d+\.\d+$/u;
const validVersion = (value) => Boolean(value) && semverPattern.test(value);

const metadataVersion = (text) => {
  if (!text) {
    return null;
  }

  const frontmatter = text.match(/^---\n(?<frontmatter>[\s\S]*?)\n---/u)?.groups.frontmatter;

  return (
    frontmatter
      ?.match(/^\s+version:\s*["']?(?<version>[^"'\n]+)["']?$/mu)
      ?.groups.version?.trim() ?? null
  );
};

const changedSkillFile = (changedFile) => {
  const match = changedFile.match(/^(?<directory>(?:skills|incubator\/skills)\/[^/]+\/[^/]+)\//u);

  return match ? `${match.groups.directory}/SKILL.md` : null;
};

const uniqueChangedSkillFiles = (files) =>
  [...new Set(files.map(changedSkillFile).filter(Boolean))].toSorted();

const validateVersionIncrease = (
  skillFile,
  { baseVersion, currentVersion },
  { errors, reasons },
) => {
  if (!baseVersion || !validVersion(currentVersion)) {
    errors.push(`${skillFile}: changed skills require metadata.version with x.y.z semver`);

    return;
  }

  if (!semverPattern.test(baseVersion) || compareSemver(currentVersion, baseVersion) <= 0) {
    errors.push(
      `${skillFile} metadata.version must increase from ${baseVersion} to a higher semver; got ${currentVersion}`,
    );

    return;
  }

  reasons.push(`${skillFile} metadata.version changed from ${baseVersion} to ${currentVersion}`);
};

const validateNewSkill = (skillFile, currentVersion, { errors, reasons }) => {
  if (validVersion(currentVersion)) {
    reasons.push(`${skillFile} added at ${currentVersion}`);
  } else {
    errors.push(`${skillFile}: new skills must set metadata.version with x.y.z semver`);
  }
};

export const validateChangedSkills = (files, { baseRef, headRef }, { errors, reasons }) => {
  for (const skillFile of uniqueChangedSkillFiles(files)) {
    const baseText = readGitFile(baseRef, skillFile);
    const currentText = readTargetFile(skillFile, headRef);
    const baseVersion = metadataVersion(baseText);
    const currentVersion = metadataVersion(currentText);

    if (!baseText && currentText) {
      validateNewSkill(skillFile, currentVersion, { errors, reasons });

      continue;
    }

    if (baseText && !currentText) {
      reasons.push(`${skillFile} removed`);

      continue;
    }

    validateVersionIncrease(skillFile, { baseVersion, currentVersion }, { errors, reasons });
  }
};
