import { optionalReleaseEndpoints } from "./optional-release-endpoints.mjs";
import { execFileSync } from "node:child_process";
import { descriptorSchemaPath } from "./plugin-source-reader.mjs";
import { pluginRegistryPath } from "./plugin-source-path.mjs";
import { readPluginSourceRevision } from "./plugin-source-revision.mjs";

export const optionalInputs = ({ descriptor, source }, product) => [
  "LICENSE",
  "pnpm-lock.yaml",
  "scripts/lib",
  descriptor,
  descriptorSchemaPath(descriptor),
  ...product.inputs(source),
];

const head = () => execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).trim();

const committedSelection = (product) => {
  if (product.readSource) {
    return { source: product.readSource(), verify: () => true };
  }

  const revision = head();
  const selected = readPluginSourceRevision(process.cwd(), revision, product.family);
  const inputs = [pluginRegistryPath, ...optionalInputs(selected, product)];

  const verify = () => {
    const changes = execFileSync("git", ["status", "--porcelain", "--", ...inputs], {
      encoding: "utf-8",
    });

    if (head() !== revision || changes.length) {
      throw new Error(
        `Optional release inputs must match commit ${revision} for ${product.family}`,
      );
    }
  };

  return { source: selected.source, verify };
};

export const committedEntries = async (product) => {
  const { source, verify } = committedSelection(product);

  verify();
  const files = await product.entries(product.endpoint);
  verify();
  const manifest = JSON.parse(files.find((file) => file.path === ".codex-plugin/plugin.json").data);

  if (manifest.name !== source.name || manifest.version !== source.version) {
    throw new Error("Optional archive identity differs from the selected descriptor");
  }

  return { entries: files, descriptor: source };
};

export const optionalProducts = {
  focus: {
    family: "stark-ai-focus",
    archive: "focus-plugin.zip",
    endpoint: optionalReleaseEndpoints.focus,
    publisherField: "publisher",
    inputs: ({ skills }) => [
      "scripts/plugin/package-focus-plugin.mjs",
      "scripts/plugin/focus-package-content.mjs",
      "scripts/focus-profiles/generate.mjs",
      "plugin-sources/stark-ai-focus/assets",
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
    family: "stark-ai-ads",
    archive: "ads-plugin.zip",
    endpoint: optionalReleaseEndpoints.ads,
    publisherField: "author",
    inputs: ({ skill, assets }) => [
      "scripts/plugin/package-ads-plugin.mjs",
      "scripts/plugin/ads-plugin-source.mjs",
      "scripts/plugin/ads-plugin-manifests.mjs",
      "plugin-sources/stark-ai-ads/evidence/availability.json",
      skill.source,
      ...Object.values(assets),
    ],
    entries: async (serverUrl) => {
      const { buildAdsPluginEntries } = await import("../plugin/package-ads-plugin.mjs");

      return buildAdsPluginEntries({ serverUrl }).entries;
    },
  },
};
