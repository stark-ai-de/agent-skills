import { optionalReleaseEndpoints } from "./optional-release-endpoints.mjs";

export const optionalProducts = {
  focus: {
    descriptor: "plugins/stark-ai-focus.source.json",
    archive: "focus-plugin.zip",
    endpoint: optionalReleaseEndpoints.focus,
    publisherField: "publisher",
    inputs: ({ skills }) => [
      "scripts/plugin/package-focus-plugin.mjs",
      "scripts/plugin/focus-package-content.mjs",
      "scripts/focus-profiles/generate.mjs",
      "plugins/assets/stark-ai-focus",
      ...skills.map((name) => `skills/productivity/${name}`),
    ],
    admitted: ({ skills }, exists) =>
      skills.every((name) => exists(`skills/productivity/${name}/SKILL.md`)),
    entries: async (endpoint) => {
      const { buildFocusEntries } = await import("../plugin/package-focus-plugin.mjs");

      return buildFocusEntries({ channel: "public", target: "openai", endpoint });
    },
  },
  ads: {
    descriptor: "plugins/stark-ai-ads.source.json",
    archive: "ads-plugin.zip",
    endpoint: optionalReleaseEndpoints.ads,
    publisherField: "author",
    inputs: ({ skill, assets }) => [
      "scripts/plugin/package-ads-plugin.mjs",
      skill.source,
      ...Object.values(assets),
    ],
    entries: async (serverUrl) => {
      const { buildAdsPluginEntries } = await import("../plugin/package-ads-plugin.mjs");

      return buildAdsPluginEntries({ serverUrl }).entries;
    },
  },
};
