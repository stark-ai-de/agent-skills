import { validateSkillSource } from "./bundle-skill-paths.mjs";
import { loadReleaseDescriptorFile } from "./release-descriptor.mjs";
import { developerDescriptorPath } from "./plugin-source-reader.mjs";

const checkMembership = ({ root, bundle, bundleFile, allowedProducts }, errors) => {
  const skillNames = new Set();
  const sourcePaths = new Set();

  for (const entry of bundle.skills) {
    if (skillNames.has(entry.name)) {
      errors.push(`${bundleFile}: duplicate skill name ${entry.name}`);
    }

    if (sourcePaths.has(entry.source)) {
      errors.push(`${bundleFile}: duplicate skill source ${entry.source}`);
    }

    const combinedIdentity = `${bundle.distributions.openaiPlugin}:${entry.name}`;

    if (combinedIdentity.length > 64) {
      errors.push(
        `${bundleFile}: combined OpenAI identity exceeds 64 characters: ${combinedIdentity}`,
      );
    }

    skillNames.add(entry.name);
    sourcePaths.add(entry.source);
    validateSkillSource(root, entry, errors, allowedProducts);
  }
};

const checkCodexAllowlist = ({ bundle, bundleFile, expectedSources }, errors) => {
  if (bundle.id === "codex") {
    const sources = bundle.skills.map((entry) => entry.source);

    if (sources.length !== expectedSources.length) {
      errors.push(
        `${bundleFile}: codex bundle must contain exactly ${expectedSources.length} skills`,
      );
    } else if (JSON.stringify(sources) !== JSON.stringify(expectedSources)) {
      errors.push(
        `${bundleFile}: codex skill order/membership must match the canonical skill allowlist`,
      );
    }
  }
};

const checkDistributionIdentity = ({ root, bundle, bundleFile }, errors) => {
  const releaseResult = loadReleaseDescriptorFile(root);
  errors.push(...releaseResult.errors);
  const { release } = releaseResult;

  if (release && bundleFile === developerDescriptorPath(root)) {
    if (bundle.id !== release.bundleId) {
      errors.push(`[BND-001] ${bundleFile}: membership id must match plugin source id`);
    }

    if (
      bundle.distributions?.portablePlugin !== release.pluginId ||
      bundle.distributions?.openaiPlugin !== release.openaiProfile.pluginId
    ) {
      errors.push(
        `[BND-001] ${bundleFile}: distribution plugin ids must match the plugin source pluginId`,
      );
    }
  }
};

export const validateBundleSemantics = (context, errors) => {
  checkMembership(context, errors);
  checkCodexAllowlist(context, errors);
  checkDistributionIdentity(context, errors);
};
