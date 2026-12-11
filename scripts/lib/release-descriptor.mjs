import { openAiIdentityFromSource } from "./openai-listing-identity.mjs";
import { PLUGIN_SOURCE_PATH, PLUGIN_SOURCE_SCHEMA_PATH } from "./release-descriptor-paths.mjs";
import fs from "node:fs";
import path from "node:path";

import Ajv2020 from "ajv/dist/2020.js";

import { listingIdentityFromSource } from "./listing-identity.mjs";

import { releaseDescriptorErrors } from "./release-descriptor-invariants.mjs";

const moduleRoot = path.resolve(import.meta.dirname, "../..");

const readJson = function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
};

const identityFromSource = function identityFromSource(source) {
  return {
    ...listingIdentityFromSource(source),
    openaiProfile: openAiIdentityFromSource(source),
    openaiProfiles: (
      source.openai?.releaseProfiles ?? [source.openai?.activeProfile ?? "existing-skills-only"]
    ).map((profile) => openAiIdentityFromSource(source, profile)),
    schemaVersion: source.schemaVersion,
    submissionType: source.submissionType,
    publicListingStrategy: source.publicListingStrategy,
    contractSnapshots: source.contractSnapshots,
    build: source.build,
  };
};

export const membershipFromSource = function membershipFromSource(source) {
  return {
    $schema: source.$schema,
    schemaVersion: source.schemaVersion,
    id: source.id,
    displayName: source.displayName,
    description: source.description,
    skills: source.skills,
    ...(source.mcp && { mcp: source.mcp }),
    distributions: source.distributions,
  };
};

const loadPluginSourceFile = function loadPluginSourceFile(root = moduleRoot) {
  const resolvedRoot = path.resolve(root);
  const descriptorPath = path.join(resolvedRoot, PLUGIN_SOURCE_PATH);
  const schemaPath = path.join(resolvedRoot, PLUGIN_SOURCE_SCHEMA_PATH);

  if (!fs.lstatSync(schemaPath, { throwIfNoEntry: false })?.isFile()) {
    return { source: null, errors: [`[FOUND-001] ${PLUGIN_SOURCE_SCHEMA_PATH} is missing`] };
  }

  if (!fs.lstatSync(descriptorPath, { throwIfNoEntry: false })?.isFile()) {
    return { source: null, errors: [`[FOUND-001] ${PLUGIN_SOURCE_PATH} is missing`] };
  }

  let source;

  try {
    source = readJson(descriptorPath);
  } catch (error) {
    return { source: null, errors: [`[FOUND-001] ${PLUGIN_SOURCE_PATH}: ${error.message}`] };
  }

  const schema = readJson(schemaPath);
  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

  if (!validate(source)) {
    return {
      source,
      errors: validate.errors.map(
        (error) => `[FOUND-001] ${PLUGIN_SOURCE_PATH}${error.instancePath || "/"} ${error.message}`,
      ),
    };
  }

  return { source, errors: releaseDescriptorErrors(source) };
};

export const loadReleaseDescriptorFile = function loadReleaseDescriptorFile(root = moduleRoot) {
  const result = loadPluginSourceFile(root);

  return {
    release: result.source ? identityFromSource(result.source) : null,
    errors: result.errors,
  };
};

export const loadValidatedRelease = function loadValidatedRelease(root = moduleRoot) {
  const result = loadReleaseDescriptorFile(root);

  if (result.errors.length > 0 || !result.release) {
    throw new Error(result.errors.join("\n"));
  }

  return result.release;
};

export const loadValidatedPluginSource = function loadValidatedPluginSource(root = moduleRoot) {
  const result = loadPluginSourceFile(root);

  if (result.errors.length > 0 || !result.source) {
    throw new Error(result.errors.join("\n"));
  }

  return result.source;
};

export const pluginIdentity = function pluginIdentity(root = moduleRoot) {
  const release = identityFromSource(loadValidatedPluginSource(root));

  return {
    name: release.pluginId,
    displayName: release.displayName,
    version: release.version,
    bundleId: release.bundleId,
    listingId: release.listingId,
    publicListingStrategy: release.publicListingStrategy,
    portableProjection: release.outputs.portableProjection,
    openaiArchive: release.outputs.openaiArchive,
    openaiProfile: release.openaiProfile,
    openaiProfiles: release.openaiProfiles,
    marketplaceTarget: release.outputs.repositoryMarketplaceTarget,
    archiveProfile: release.build.archiveProfile,
    nodeVersion: release.build.nodeVersion,
    bunVersion: release.build.bunVersion,
    pnpmVersion: release.build.pnpmVersion,
    contractSnapshots: release.contractSnapshots,
  };
};
