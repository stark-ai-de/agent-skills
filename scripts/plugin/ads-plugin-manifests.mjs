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
