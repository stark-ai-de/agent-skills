import { readGitFile, readTargetFile } from "./release-intent-input.mjs";
import {
  isOpenAiProfileOnlyChange,
  validateOpenAiProfileVersions,
} from "./release-intent-profiles.mjs";
import { isVersionIncrease, jsonDocument, semverPattern } from "./release-intent-versions.mjs";

const descriptor = "plugins/stark-ai-developer.source.json";

const metadataVersion = (text) => {
  const match = /^---\n(?<body>[\s\S]*?)\n---/u.exec(text ?? "");

  const version = /^\s+version:\s*["']?(?<version>[^"'\n]+)["']?$/mu.exec(match?.groups.body ?? "");

  return version?.groups.version.trim() ?? null;
};

const uniqueChangedSkillFiles = (files) => {
  const skillFiles = new Set();

  for (const file of files) {
    const match = /^(?<root>(?:skills|incubator\/skills)\/[^/]+\/[^/]+)\//u.exec(file);

    if (match) {
      skillFiles.add(`${match.groups.root}/SKILL.md`);
    }
  }

  return [...skillFiles].toSorted();
};

const checkSkillVersion = (skillFile, previous, current, { errors, reasons }) => {
  if (!semverPattern.test(current ?? "") || !previous) {
    errors.push(`${skillFile}: changed skills require metadata.version with x.y.z semver`);
  } else if (isVersionIncrease(previous, current)) {
    reasons.push(`${skillFile} metadata.version changed from ${previous} to ${current}`);
  } else {
    errors.push(
      `${skillFile} metadata.version must increase from ${previous} to a higher semver; got ${current}`,
    );
  }
};

const checkAddedSkill = (skillFile, version, { errors, reasons }) => {
  if (semverPattern.test(version ?? "")) {
    reasons.push(`${skillFile} added at ${version}`);
  } else {
    errors.push(`${skillFile}: new skills must set metadata.version with x.y.z semver`);
  }
};

export const validateChangedSkills = (files, { baseRef, headRef }, findings) => {
  for (const skillFile of uniqueChangedSkillFiles(files)) {
    const baseText = readGitFile(baseRef, skillFile);
    const currentText = readTargetFile(skillFile, headRef);
    const baseVersion = metadataVersion(baseText);
    const currentVersion = metadataVersion(currentText);

    if (!baseText && currentText) {
      checkAddedSkill(skillFile, currentVersion, findings);
    } else if (baseText && !currentText) {
      findings.reasons.push(`${skillFile} removed`);
    } else {
      checkSkillVersion(skillFile, baseVersion, currentVersion, findings);
    }
  }
};

const bundledSources = (sourceDescriptor) =>
  (sourceDescriptor?.skills ?? []).flatMap((skill) => {
    const source = skill?.source;

    return Object.prototype.toString.call(source) === "[object String]" ? [source] : [];
  });

const checkDescriptorVersion = (previous, next, profileOnlyChange, { errors, reasons }) => {
  if (profileOnlyChange || isVersionIncrease(previous, next)) {
    if (!profileOnlyChange || previous !== next) {
      reasons.push(`${descriptor} version changed from ${previous} to ${next}`);
    }

    return;
  }

  errors.push(
    `${descriptor} version must increase from ${previous ?? "(missing)"} to a higher semver; got ${next ?? "(missing)"}`,
  );
};

export const validateBundledPlugin = (files, { baseRef, headRef }, findings) => {
  const base = jsonDocument(readGitFile(baseRef, descriptor));
  const current = jsonDocument(readTargetFile(descriptor, headRef));
  const bundledRoots = [...new Set([...bundledSources(base), ...bundledSources(current)])];

  const bundledChanged = files.some((file) =>
    bundledRoots.some((source) => file === source || file.startsWith(`${source}/`)),
  );

  const descriptorChanged = files.includes(descriptor);

  if (bundledChanged && !descriptorChanged) {
    findings.errors.push(`${descriptor} must increase its version when a bundled skill changes`);
  }

  if (!descriptorChanged) {
    return;
  }

  const profileOnlyChange = !bundledChanged && isOpenAiProfileOnlyChange(base, current);

  checkDescriptorVersion(base?.version, current?.version, profileOnlyChange, findings);
  validateOpenAiProfileVersions(base, current, findings);
};
