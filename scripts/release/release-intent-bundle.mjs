import {
  compareSemver,
  hasBundledSkillImpact,
  validateOpenAiProfileVersions,
} from "../lib/release-profile-impact.mjs";
import { readPluginSourceRevision } from "../lib/plugin-source-revision.mjs";
import { readPluginSource, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";
import { isOpenAiProfileOnlyChange } from "./release-intent-documents.mjs";

const family = "stark-ai-developer";
const semver = /^\d+\.\d+\.\d+$/u;

const increasesVersion = (base, current) =>
  Boolean(base?.version && current?.version) &&
  semver.test(base.version) &&
  semver.test(current.version) &&
  compareSemver(current.version, base.version) > 0;

const versionLabel = (document) => document?.version ?? "(missing)";

const checkDescriptorVersion = (
  base,
  current,
  { profileOnlyChange, descriptor },
  { errors, reasons },
) => {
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
  const root = process.cwd();
  const previous = readPluginSourceRevision(root, baseRef, family);

  const target = headRef
    ? readPluginSourceRevision(root, headRef, family)
    : readPluginSource(readPluginSourceFile(root), family);

  const { descriptor, source: current } = target;
  const { source: base } = previous;
  const repointed = previous.descriptor !== descriptor;
  const bundledChanged = hasBundledSkillImpact(files, base, current);

  if (!repointed && !files.includes(descriptor)) {
    if (bundledChanged) {
      errors.push(`${descriptor} must increase its version when a bundled skill changes`);
    }

    return;
  }

  const profileOnlyChange =
    !repointed && !bundledChanged && isOpenAiProfileOnlyChange(base, current);

  checkDescriptorVersion(base, current, { profileOnlyChange, descriptor }, { errors, reasons });
  validateOpenAiProfileVersions(base, current, {
    bundledChanged: bundledChanged || repointed,
    errors,
    reasons,
  });
};
