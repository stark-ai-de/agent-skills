import fs from "node:fs";
import path from "node:path";

import { load as parseYaml } from "js-yaml";

import { loadValidatedBundle } from "./bundle-contract.mjs";
import { loadActiveSnapshotFacts } from "./contract-snapshots.mjs";
import { validateMcpSubmission } from "./openai-listing-submission.mjs";
import {
  checkListingAssets,
  checkListingPromptsAndCapabilities,
  checkListingTextLengths,
} from "./openai-listing-presentation.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { checkListingSkills } from "./openai-listing-skills.mjs";
import {
  checkListingIdentity,
  checkListingPrivacy,
  checkPublisher,
} from "./openai-listing-validation.mjs";
import { checkYamlSections } from "./openai-listing-yaml.mjs";

const isMapping = function isMapping(value) {
  return Object(value) === value && !Array.isArray(value);
};

export const allowedCategories = function allowedCategories(root) {
  const facts = loadActiveSnapshotFacts(root, "openaiSubmission");

  if (!Array.isArray(facts.allowedCategories) || facts.allowedCategories.length === 0) {
    throw new Error("[FOUND-001] submission snapshot is missing allowedCategories");
  }

  return new Set(facts.allowedCategories);
};

const parseHex = function parseHex(value) {
  return [
    Number.parseInt(value.slice(1, 3), 16) / 255,
    Number.parseInt(value.slice(3, 5), 16) / 255,
    Number.parseInt(value.slice(5, 7), 16) / 255,
  ].map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
};

const luminance = function luminance(value) {
  const [red, green, blue] = parseHex(value);

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrastRatio = function contrastRatio(first, second) {
  const lighter = Math.max(luminance(first), luminance(second));
  const darker = Math.min(luminance(first), luminance(second));

  return (lighter + 0.05) / (darker + 0.05);
};

export const validateOpenAiYaml = function validateOpenAiYaml(
  root,
  entry,
  { requireProducts = true } = {},
) {
  const errors = [];
  const metadataPath = path.join(root, entry.source, "agents", "openai.yaml");
  let metadata;

  try {
    metadata = parseYaml(fs.readFileSync(metadataPath, "utf-8"));
  } catch (error) {
    return [`${entry.source}/agents/openai.yaml: ${error.message}`];
  }

  if (!isMapping(metadata)) {
    return [`${entry.source}/agents/openai.yaml must be a mapping`];
  }

  for (const key of Object.keys(metadata)) {
    if (!["interface", "policy", "dependencies"].includes(key)) {
      errors.push(`${entry.source}/agents/openai.yaml has unsupported key ${key}`);
    }
  }

  checkYamlSections(metadata, `${entry.source}/agents/openai.yaml`, errors, {
    isMapping,
    requireProducts,
  });

  if (JSON.stringify(metadata).includes("Narrow trigger")) {
    errors.push(`${entry.source}/agents/openai.yaml contains unsupported Narrow trigger policy`);
  }

  return errors;
};

const checkListingCategory = (root, category, errors) => {
  try {
    if (!allowedCategories(root).has(category)) {
      errors.push(`listing.category is unsupported: ${category}`);
    }
  } catch (error) {
    errors.push(error.message);
  }
};

export const validateOpenAiListing = function validateOpenAiListing(root) {
  const errors = [];
  const bundle = loadValidatedBundle(root);
  let listing;

  try {
    listing = readOpenAiListing(root);
  } catch (error) {
    return { bundle, listing: null, errors: [error.message] };
  }

  validateMcpSubmission(root, listing.mcpSubmission, errors);
  const { plugin } = listing;

  if (!isMapping(plugin)) {
    errors.push("listing.plugin must be a mapping");

    return { bundle, listing, errors };
  }

  checkListingIdentity({ root, plugin, bundle }, errors);
  checkListingTextLengths(plugin, errors);

  checkListingCategory(root, plugin.category, errors);

  checkListingPromptsAndCapabilities(plugin, errors);
  checkListingAssets(root, plugin, { isMapping, contrastRatio }, errors);

  checkPublisher(root, listing, isMapping, errors);

  checkListingSkills({ root, listing, bundle, validateOpenAiYaml }, errors);

  checkListingPrivacy(listing, errors);

  return { bundle, listing, errors: [...new Set(errors)] };
};

export { contrastRatio };
