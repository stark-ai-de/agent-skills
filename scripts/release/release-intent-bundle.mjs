import {
  compareSemver,
  hasBundledSkillImpact,
  validateOpenAiProfileVersions,
} from "../lib/release-profile-impact.mjs";
import { readGitFile, readTargetFile } from "./release-intent-inputs.mjs";
import { isOpenAiProfileOnlyChange, pluginSource } from "./release-intent-documents.mjs";

const descriptor = "plugins/stark-ai-developer.source.json";
const semver = /^\d+\.\d+\.\d+$/u;

const increasesVersion = (base, current) =>
  Boolean(base?.version && current?.version) &&
  semver.test(base.version) &&
  semver.test(current.version) &&
  compareSemver(current.version, base.version) > 0;

const versionLabel = (document) => document?.version ?? "(missing)";

const checkDescriptorVersion = (base, current, profileOnlyChange, { errors, reasons }) => {
  if (!profileOnlyChange && !increasesVersion(base, current)) {
    errors.push(
      `${descriptor} version must increase from ${versionLabel(base)} to a higher semver; got ${versionLabel(current)}`,
    );

    return;
  }

  if (!profileOnlyChange || base.version !== current.version) {
    reasons.push(`${descriptor} version changed from ${base.version} to ${current.version}`);
  }
};

export const validateBundledPlugin = (files, { baseRef, headRef }, { errors, reasons }) => {
  const base = pluginSource(readGitFile(baseRef, descriptor));
  const current = pluginSource(readTargetFile(descriptor, headRef));
  const bundledChanged = hasBundledSkillImpact(files, base, current);

  if (!files.includes(descriptor)) {
    if (bundledChanged) {
      errors.push(`${descriptor} must increase its version when a bundled skill changes`);
    }

    return;
  }

  const profileOnlyChange = !bundledChanged && isOpenAiProfileOnlyChange(base, current);
  checkDescriptorVersion(base, current, profileOnlyChange, { errors, reasons });
  validateOpenAiProfileVersions(base, current, { bundledChanged, errors, reasons });
};
