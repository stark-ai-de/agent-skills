import assert from "node:assert/strict";
import { compareDirectoryIdentity } from "../lib/openai-directory-comparison.mjs";
import {
  packageIdentityFromDirectoryDocument,
  pluginIdentityFromListing,
  sanitizeDirectoryDocument,
} from "../lib/openai-directory-identities.mjs";

const matchingExpectedIdentity = function matchingExpectedIdentity(overrides = {}) {
  return {
    pluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    ...pluginIdentityFromListing(matchingListing),
    skillRecords: matchingSkillRecords,
    skillsOnly: { mcpServers: [], appManifest: null },
    ...overrides,
  };
};

const matchingDirectory = function matchingDirectory(overrides = {}) {
  return {
    id: "plugins_6a85d98a7bc48191879aedd91610271e",
    name: "stark-ai-developer",
    status: "ENABLED",
    creator_account_user_id: "user-should-never-be-logged",
    release: {
      version: "1.0.0",
      display_name: "stark AI Developer",
      mcp_servers: [],
      app_manifest: null,
      interface: {
        developer_name: "servrox solutions UG",
        category: "Developer Tools",
        capabilities: ["Turn rough feature ideas into implementation-ready specifications."],
        default_prompts: ["Turn this feature idea into an implementation-ready specification."],
        website_url: "https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-developer/",
        privacy_policy_url: "https://stark-ai-de.github.io/agent-skills/privacy/",
        terms_of_service_url: "https://stark-ai-de.github.io/agent-skills/terms/",
        brand_color: "#0021C7",
        short_description: "portal-rewritten-short",
        long_description: "portal-rewritten-long",
      },
      skills: [
        {
          name: "beta",
          description: "Beta skill description.",
          interface: {
            display_name: "Beta",
            short_description: "Beta short.",
            default_prompt: "Do beta.",
            iconography: "radar",
          },
        },
        {
          name: "alpha",
          description: "Alpha skill description.",
          interface: {
            display_name: "Alpha",
            short_description: "Alpha short.",
            default_prompt: "Do alpha.",
            iconography: "bolt",
          },
        },
      ],
    },
    ...overrides,
  };
};

const matchingListing = {
  plugin: {
    name: "stark-ai-developer",
    version: "1.0.0",
    displayName: "stark AI Developer",
    developerName: "servrox solutions UG",
    category: "Developer Tools",
    capabilities: ["Turn rough feature ideas into implementation-ready specifications."],
    starterPrompts: ["Turn this feature idea into an implementation-ready specification."],
    urls: {
      chatgptPlugin: "https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
      website: "https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-developer/",
      privacyPolicy: "https://stark-ai-de.github.io/agent-skills/privacy/",
      termsOfService: "https://stark-ai-de.github.io/agent-skills/terms/",
    },
    brandColors: { light: "#0021C7" },
  },
  skills: [
    { name: "beta", portalGlyph: "radar" },
    { name: "alpha", portalGlyph: "bolt" },
  ],
};

const matchingSkillRecords = [
  {
    name: "alpha",
    description: "Alpha skill description.",
    displayName: "Alpha",
    shortDescription: "Alpha short.",
    defaultPrompt: "Do alpha.",
    portalGlyph: "bolt",
  },
  {
    name: "beta",
    description: "Beta skill description.",
    displayName: "Beta",
    shortDescription: "Beta short.",
    defaultPrompt: "Do beta.",
    portalGlyph: "radar",
  },
];

const listingIdentity = pluginIdentityFromListing(matchingListing);

assert.equal(listingIdentity.category, matchingListing.plugin.category);

assert.equal(listingIdentity.brandColor, matchingListing.plugin.brandColors.light.toLowerCase());

const directoryIdentity = packageIdentityFromDirectoryDocument(matchingDirectory());

assert.deepEqual(
  directoryIdentity.skillRecords.map((skill) => skill.name),
  ["alpha", "beta"],
);

assert.deepEqual(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity,
  }),
  [],
);

const versionMismatch = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      version: "1.0.1",
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: versionMismatch,
  }).join("\n"),
  /version mismatch/u,
);

const categoryMismatch = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      interface: {
        ...matchingDirectory().release.interface,
        category: "Productivity",
      },
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: categoryMismatch,
  }).join("\n"),
  /category mismatch/u,
);

const glyphMismatch = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      skills: matchingDirectory().release.skills.map((skill) =>
        skill.name === "alpha"
          ? { ...skill, interface: { ...skill.interface, iconography: "code" } }
          : skill,
      ),
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: glyphMismatch,
  }).join("\n"),
  /skill alpha portalGlyph mismatch/u,
);

const descriptionMismatch = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      skills: matchingDirectory().release.skills.map((skill) =>
        skill.name === "beta" ? { ...skill, description: "rewritten" } : skill,
      ),
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: descriptionMismatch,
  }).join("\n"),
  /skill beta description mismatch/u,
);

const mcpServersPresent = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      mcp_servers: [{ name: "unexpected" }],
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: mcpServersPresent,
  }).join("\n"),
  /mcp_servers must be \[\]/u,
);

const appManifestPresent = packageIdentityFromDirectoryDocument(
  matchingDirectory({
    release: {
      ...matchingDirectory().release,
      app_manifest: { name: "unexpected" },
    },
  }),
);

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: appManifestPresent,
  }).join("\n"),
  /app_manifest must be null/u,
);

const disabled = packageIdentityFromDirectoryDocument(matchingDirectory({ status: "DISABLED" }));

assert.match(
  compareDirectoryIdentity({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedIdentity: matchingExpectedIdentity(),
    directoryIdentity: disabled,
  }).join("\n"),
  /status is "DISABLED"/u,
);

const sanitized = JSON.stringify(sanitizeDirectoryDocument(matchingDirectory()));

assert.equal(sanitized.includes("creator_account_user_id"), false);

assert.equal(sanitized.includes("user-should-never-be-logged"), false);

assert.equal(sanitized.includes("portal-rewritten-short"), false);

await import("./openai-directory-fetch-cases.mjs");

console.log("openai directory identity tests passed");
