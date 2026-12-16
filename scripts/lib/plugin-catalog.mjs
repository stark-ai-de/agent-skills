import Ajv2020 from "ajv/dist/2020.js";
import availabilitySchema from "./plugin-availability.schema.json" with { type: "json" };
import { listingArtifactPaths, listingIdentityFromSource } from "./listing-identity.mjs";
import { openAiIdentityFromSource } from "./openai-listing-identity.mjs";
import { listingForOpenAiIdentity } from "./openai-profile-presentation.mjs";
import { selectAvailability } from "./plugin-availability.mjs";
import { developerLocalRoutes, directoryRoute } from "./plugin-installation.mjs";
import { pluginSourcePointers } from "./plugin-source-path.mjs";
import {
  descriptorSchemaPath,
  readPluginSource,
  readPluginSourceFile,
} from "./plugin-source-reader.mjs";

const validateAvailability = new Ajv2020().compile(availabilitySchema);

const developerIdentities = (read, source) => {
  const { listing } = listingArtifactPaths(listingIdentityFromSource(source));
  const listingData = JSON.parse(read(listing));

  return source.openai.releaseProfiles.map((profile) => {
    const identity = openAiIdentityFromSource(source, profile);
    const { plugin } = listingForOpenAiIdentity(listingData, identity);

    const sectionId =
      profile === "existing-skills-only" ? "install-with-chatgpt" : "developer-tools";

    return {
      ...identity,
      description: plugin.longDescription,
      shortDescription: plugin.shortDescription,
      capabilities: plugin.capabilities,
      starters: plugin.starterPrompts,
      policies: plugin.urls,
      skillRefs: source.skills.map((skill) => ({ ...skill, channel: "public" })),
      runtimeRefs: identity.transport === "http" ? ["packages/skill-metadata-mcp"] : [],
      routes: [
        directoryRoute(source.pluginId, identity.pluginId, sectionId),
        ...(profile === "existing-skills-only" ? developerLocalRoutes : []),
      ],
    };
  });
};

const focusSkill = (read, name) => {
  const directory = `skills/productivity/${name}`;
  const publicSkill = read(`${directory}/SKILL.md`) !== undefined;
  const source = publicSkill ? directory : `incubator/${directory}`;

  if (!publicSkill && read(`${source}/SKILL.md`) === undefined) {
    throw new Error(`Missing Focus skill: ${name}`);
  }

  return { name, source, channel: publicSkill ? "public" : "candidate" };
};

const optionalIdentity = (read, source) => {
  const focus = source.name === "stark-ai-focus";

  return {
    pluginId: source.name,
    listingUrl: source.chatgptPlugin,
    displayName: source.displayName,
    version: source.version,
    transport: focus ? source.connection.type : "OAuth MCP",
    description: source.description,
    shortDescription: source.shortDescription,
    capabilities: focus ? ["Adaptive replies", "Bionic Reading", "Reader"] : source.capabilities,
    starters: focus ? source.starters : source.starterPrompts,
    policies: focus
      ? {
          support: source.support,
          privacyPolicy: source.privacyPolicy,
          termsOfService: source.termsOfService,
        }
      : source.urls,
    skillRefs: focus
      ? source.skills.map((name) => focusSkill(read, name))
      : [{ ...source.skill, channel: "public" }],
    runtimeRefs: [focus ? "packages/focus-mcp" : "packages/openai-ads-mcp"],
    routes: [directoryRoute(source.name, source.name, "install-with-chatgpt")],
  };
};

const loadPluginFamily = (root, family) => {
  const read = readPluginSourceFile(root);
  const { descriptor, source } = readPluginSource(read, family);
  const schemaPath = descriptorSchemaPath(descriptor);
  const validate = new Ajv2020({ strict: true }).compile(JSON.parse(read(schemaPath)));

  if (!validate(source)) {
    throw new Error(`Invalid plugin descriptor: ${descriptor}`);
  }

  const observations = JSON.parse(
    read(`plugin-sources/${family}/evidence/availability.json`) ?? "[]",
  );

  if (!validateAvailability(observations)) {
    throw new Error(`Invalid plugin availability evidence: ${family}`);
  }

  const identities = source.pluginId
    ? developerIdentities(read, source)
    : [optionalIdentity(read, source)];

  return {
    family,
    descriptor,
    guidePath: `plugin-sources/${family}/docs/guide.md`,
    identities: identities.map((identity) => ({
      ...identity,
      family,
      availability: selectAvailability(observations, {
        distributionId: identity.pluginId,
        profileId: identity.profile,
        kind: "directory",
        host: "chatgpt",
      }),
    })),
  };
};

export const loadPluginCatalog = (root) =>
  Object.keys(pluginSourcePointers(readPluginSourceFile(root))).map((family) =>
    loadPluginFamily(root, family),
  );
