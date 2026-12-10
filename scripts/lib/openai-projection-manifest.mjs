import { openAiImageFiles } from "./openai-images.mjs";

const manifestInterface = ({ plugin }, listing) => ({
  displayName: plugin.displayName,
  shortDescription: plugin.shortDescription,
  longDescription: plugin.longDescription,
  developerName: plugin.developerName,
  category: plugin.category,
  capabilities: plugin.capabilities,
  defaultPrompt: plugin.starterPrompts,
  ...Object.fromEntries(
    openAiImageFiles(listing).map(({ field, name }) => [field, `./assets/${name}`]),
  ),
  websiteURL: plugin.urls.website,
  privacyPolicyURL: plugin.urls.privacyPolicy,
  termsOfServiceURL: plugin.urls.termsOfService,
  supportURL: plugin.urls.support,
  brandColor: plugin.brandColors.light,
  brandColorDark: plugin.brandColors.dark,
});

export const openAiManifestFromListing = function openAiManifestFromListing(listing) {
  const { plugin } = listing;

  const manifest = {
    name: plugin.name,
    version: plugin.version,
    description: plugin.longDescription,
    author: {
      name: listing.publisher.legalName,
    },
    skills: "./skills/",
  };

  const profile = listing.submissionProfile;
  const transport = profile?.transport;

  if (transport !== undefined && transport !== "none") {
    manifest.mcpServers = "./.mcp.json";
  }

  if (transport === "stdio") {
    manifest.requires_local_executor = true;
  }

  if (transport !== "none" && profile && listing.mcpSubmission) {
    manifest.extensions = { "com.openai": structuredClone(listing.mcpSubmission) };
  }

  manifest.interface = manifestInterface({ plugin }, listing);

  return manifest;
};
