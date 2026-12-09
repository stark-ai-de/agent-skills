import { pluginMarketplaceSource } from "./plugin-listing";
import type { StarkAiDeveloperListing } from "./plugin-listing";

export const PLUGIN_MARKETPLACE_SOURCE = pluginMarketplaceSource();

export const pluginMarketplaceAddCommand = function pluginMarketplaceAddCommand(): string {
  return `codex plugin marketplace add ${PLUGIN_MARKETPLACE_SOURCE}`;
};

export const pluginAddCommand = function pluginAddCommand(
  listing: StarkAiDeveloperListing,
): string {
  return `codex plugin add ${listing.plugin.name}`;
};

export const standaloneSkillsInstallCommand = function standaloneSkillsInstallCommand(
  listing: StarkAiDeveloperListing,
): string {
  const skillNames = listing.skills.map((skill) => skill.name).join(" ");

  return `npx skills@latest add ${PLUGIN_MARKETPLACE_SOURCE} --skill ${skillNames}`;
};
