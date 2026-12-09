import { regularFile } from "./ads-plugin-source.mjs";

export const adsPluginManifest = (source) => ({
  name: source.name,
  version: source.version,
  description: source.description,
  author: { name: source.author },
  homepage: source.urls.website,
  repository: "https://github.com/stark-ai-de/agent-skills",
  license: "Apache-2.0",
  keywords: ["advertising", "openai-ads", "campaigns", "reporting"],
  skills: "./skills/",
  mcpServers: "./.mcp.json",
  interface: {
    displayName: source.displayName,
    shortDescription: source.shortDescription,
    longDescription: source.description,
    developerName: source.author,
    category: source.category,
    capabilities: source.capabilities,
    defaultPrompt: source.starterPrompts,
    websiteURL: source.urls.website,
    privacyPolicyURL: source.urls.privacyPolicy,
    termsOfServiceURL: source.urls.termsOfService,
    supportURL: source.urls.support,
    logo: "./assets/logo.png",
    logoDark: "./assets/logo-dark.png",
    composerIcon: "./assets/composer-icon.png",
    composerIconDark: "./assets/composer-icon-dark.png",
    brandColor: "#0021C7",
    brandColorDark: "#7FA0FF",
  },
  extensions: {
    "com.openai": {
      onboardingSkill: `./skills/${source.skill.name}/SKILL.md`,
      review: source.review,
      publication: source.publication,
    },
  },
});

export const adsPluginMcpManifest = (deployment) => ({
  mcpServers: {
    "openai-ads": {
      url: deployment.serverUrl,
      extensions: {
        "com.openai": {
          auth: {
            type: "oauth",
            client: {
              mode: "provided",
              clientId: deployment.clientId,
              tokenEndpointAuthMethod: "none",
            },
            authorizationServerBase: deployment.origin,
            authorizationUrl: `${deployment.origin}/oauth/authorize`,
            tokenUrl: `${deployment.origin}/oauth/token`,
            resource: deployment.serverUrl,
            baseScopes: ["ads:read", "offline_access"],
            defaultScopes: ["ads:read", "ads:write", "offline_access"],
          },
        },
      },
    },
  },
});

export const adsPluginMetadataEntries = (root, source, deployment, json) => [
  { path: ".codex-plugin/plugin.json", data: json(adsPluginManifest(source)) },
  { path: ".mcp.json", data: json(adsPluginMcpManifest(deployment)) },
  { path: "assets/logo.png", data: regularFile(root, source.assets.logo) },
  { path: "assets/logo-dark.png", data: regularFile(root, source.assets.logoDark) },
  { path: "assets/composer-icon.png", data: regularFile(root, source.assets.composerIcon) },
  {
    path: "assets/composer-icon-dark.png",
    data: regularFile(root, source.assets.composerIconDark),
  },
  { path: "LICENSE", data: regularFile(root, "LICENSE") },
  {
    path: "README.md",
    data: Buffer.from(
      `# ${source.displayName}\n\n${source.description}\n\nThis generated package contains the unchanged canonical ${source.skill.name} skill and the OAuth-enabled remote MCP connection at ${deployment.serverUrl}.\n\nThe server is deployed separately; installing this archive does not deploy it. Configure the public client ${deployment.clientId} with the exact callback URL displayed by the OpenAI connection flow.\n\nPackage checks do not establish service availability, Ads account access, completed review or public publication. See ${source.urls.website}.\n`,
    ),
  },
];

export const adsSourceManifestEntry = (
  entries,
  source,
  deployment,
  { digest, json, sourceSha256 },
) => {
  const files = entries
    .map((entry) => ({
      path: entry.path,
      sha256: digest(entry.data),
      byteLength: entry.data.length,
      mode: entry.mode === 0o755 ? "0755" : "0644",
    }))
    .toSorted((a, b) => Buffer.from(a.path).compare(Buffer.from(b.path)));

  return {
    path: "SOURCE-MANIFEST.json",
    data: json({
      schemaVersion: 1,
      plugin: source.name,
      version: source.version,
      archiveProfile: "zip-store-v1",
      sourceSha256: sourceSha256,
      serverUrl: deployment.serverUrl,
      oauthClientId: deployment.clientId,
      deploymentVerified: false,
      files,
    }),
  };
};
