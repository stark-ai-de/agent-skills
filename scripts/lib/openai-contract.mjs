import { asString } from "./openai-directory-skill-records.mjs";
import fs from "node:fs";
import path from "node:path";

import { load as parseYaml } from "js-yaml";

import { loadValidatedBundle } from "./bundle-contract.mjs";
import { loadActiveSnapshotFacts } from "./contract-snapshots.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { packageAuthorName, readRepoPackage } from "./release-package-metadata.mjs";
import { reviewCaseErrors } from "./openai-review-cases.mjs";
import { validateReadmeListingShield } from "./openai-listing-assets.mjs";
import { checkListingAssets } from "./openai-listing-presentation.mjs";
import { validateUrl } from "./openai-listing-url.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { PORTAL_GLYPHS } from "./openai-directory-policy.mjs";
import { validSkillProducts } from "./openai-skill-products.mjs";


const ALLOWED_INTERFACE_KEYS = new Set([
  "display_name",
  "short_description",
  "icon_small",
  "icon_large",
  "brand_color",
  "default_prompt",
]);

const ALLOWED_POLICY_KEYS = new Set(["products", "allow_implicit_invocation"]);
// ISO 3166-1 alpha-2 assignments. Intl.DisplayNames also accepts regions such
// as EU and returns "Unknown Region" for ZZ, so it cannot validate countries.

const ISO_3166_ALPHA_2 = new Set(
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  ),
);

const isMapping = function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

export const validateOpenAiYaml = function validateOpenAiYaml(root, entry, { requireProducts = true } = {}) {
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

  if (isMapping(metadata.interface)) {
    for (const key of Object.keys(metadata.interface)) {
      if (!ALLOWED_INTERFACE_KEYS.has(key)) {
        errors.push(`${entry.source}/agents/openai.yaml interface has unsupported key ${key}`);
      }
    }

    if (
      asString(metadata.interface.display_name) === undefined ||
      !metadata.interface.display_name.trim()
    ) {
      errors.push(`${entry.source}/agents/openai.yaml interface.display_name is required`);
    }

    if (
      asString(metadata.interface.short_description) === undefined ||
      metadata.interface.short_description.length < 25 ||
      metadata.interface.short_description.length > 64
    ) {
      errors.push(
        `${entry.source}/agents/openai.yaml interface.short_description must be 25-64 characters`,
      );
    }

    if (
      asString(metadata.interface.default_prompt) === undefined ||
      !metadata.interface.default_prompt.trim()
    ) {
      errors.push(`${entry.source}/agents/openai.yaml interface.default_prompt is required`);
    }
  } else {
    errors.push(`${entry.source}/agents/openai.yaml interface must be a mapping`);
  }

  if (isMapping(metadata.policy)) {
    for (const key of Object.keys(metadata.policy)) {
      if (!ALLOWED_POLICY_KEYS.has(key)) {
        errors.push(`${entry.source}/agents/openai.yaml policy has unsupported key ${key}`);
      }
    }

    if (!validSkillProducts(metadata.policy.products, requireProducts)) {
      errors.push(
        `${entry.source}/agents/openai.yaml policy.products must contain unique CHAT/CODEX values`,
      );
    }

    if (![true, false].includes(metadata.policy.allow_implicit_invocation)) {
      errors.push(
        `${entry.source}/agents/openai.yaml policy.allow_implicit_invocation must be boolean`,
      );
    }
  } else {
    errors.push(`${entry.source}/agents/openai.yaml policy must be a mapping`);
  }

  if (metadata.dependencies !== undefined) {
    if (!isMapping(metadata.dependencies) || !Array.isArray(metadata.dependencies.tools)) {
      errors.push(`${entry.source}/agents/openai.yaml dependencies.tools must be an array`);
    }

    if (isMapping(metadata.dependencies)) {
      for (const key of Object.keys(metadata.dependencies)) {
        if (key !== "tools") {
          errors.push(`${entry.source}/agents/openai.yaml dependencies has unsupported key ${key}`);
        }
      }
    }
  }

  if (JSON.stringify(metadata).includes("Narrow trigger")) {
    errors.push(`${entry.source}/agents/openai.yaml contains unsupported Narrow trigger policy`);
  }

  return errors;
};

const validateMcpSubmission = function validateMcpSubmission(root, submission, errors) {
  if (submission === undefined) {
    return;
  }

  if (!isMapping(submission)) {
    errors.push("listing.mcpSubmission must be a mapping");

    return;
  }

  const { review, publication } = submission;

  if (!isMapping(review) || !isMapping(review.test_cases)) {
    errors.push("listing.mcpSubmission.review.test_cases must be a mapping");
  } else {
    errors.push(
      ...reviewCaseErrors(
        review.test_cases,
        loadActiveSnapshotFacts(root, "openaiSubmission").reviewCaseCounts,
      ),
    );

    if (
      ![true, false].includes(review.commerce) ||
      asString(review.commerce_description) === undefined ||
      !review.commerce_description.trim()
    ) {
      errors.push("listing.mcpSubmission.review commerce fields are invalid");
    }

    validateUrl(
      review.demo_recording_url,
      "listing.mcpSubmission.review.demo_recording_url",
      errors,
    );
  }

  if (!isMapping(publication)) {
    errors.push("listing.mcpSubmission.publication must be a mapping");

    return;
  }

  if (asString(publication.release_notes) === undefined || !publication.release_notes.trim()) {
    errors.push("listing.mcpSubmission.publication.release_notes is required");
  }

  if (
    "countries" in publication &&
    (!Array.isArray(publication.countries) ||
      publication.countries.some(
        (country) => asString(country) === undefined || !ISO_3166_ALPHA_2.has(country),
      ))
  ) {
    errors.push("listing.mcpSubmission.publication.countries must contain ISO country codes");
  }

  if (
    !isMapping(publication.translations) ||
    !isMapping(publication.translations["de-DE"]) ||
    asString(publication.translations["de-DE"].subtitle) === undefined ||
    !publication.translations["de-DE"].subtitle.trim() ||
    publication.translations["de-DE"].subtitle.length > 30 ||
    asString(publication.translations["de-DE"].description) === undefined ||
    !publication.translations["de-DE"].description.trim() ||
    publication.translations["de-DE"].description.length > 4000
  ) {
    errors.push("listing.mcpSubmission.publication.translations.de-DE is invalid");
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
  // The base listing is anchored to listingId below; projections apply the selected OpenAI identity.

  let identity;

  try {
    identity = pluginIdentity(root);
  } catch (error) {
    errors.push(error.message);
  }

  if (identity) {
    if (plugin.version !== identity.version) {
      errors.push("[REL-001] listing.plugin.version must match the release descriptor");
    }

    if (asString(plugin.version) !== undefined) {
      validateReadmeListingShield(root, plugin.version, errors);
    }

    if (plugin.name !== identity.listingId) {
      errors.push("[REL-001] listing.plugin.name must match the release listingId");
    }

    if (
      identity.publicListingStrategy === "single-plugin-six-bundled-skills" &&
      bundle.skills.length !== 6
    ) {
      errors.push("[REL-001] one-listing strategy requires exactly six bundled skills");
    }
  }

  if (asString(plugin.displayName) === undefined || plugin.displayName.length > 30) {
    errors.push("listing.plugin.displayName must be at most 30 characters");
  }

  if (asString(plugin.shortDescription) === undefined || plugin.shortDescription.length > 30) {
    errors.push("listing.plugin.shortDescription must be at most 30 characters");
  }

  if (asString(plugin.longDescription) === undefined || plugin.longDescription.length > 4000) {
    errors.push("listing.plugin.longDescription must be at most 4000 characters");
  }

  if (asString(plugin.developerName) === undefined || plugin.developerName.length > 80) {
    errors.push("listing.plugin.developerName must be at most 80 characters");
  }

  try {
    if (!allowedCategories(root).has(plugin.category)) {
      errors.push(`listing.plugin.category is unsupported: ${plugin.category}`);
    }
  } catch (error) {
    errors.push(error.message);
  }

  if (
    !Array.isArray(plugin.capabilities) ||
    plugin.capabilities.length > 20 ||
    plugin.capabilities.some(
      (capability) => asString(capability) === undefined || capability.length > 120,
    )
  ) {
    errors.push(
      "listing.plugin.capabilities must contain at most 20 strings of at most 120 characters",
    );
  }

  if (
    !Array.isArray(plugin.starterPrompts) ||
    plugin.starterPrompts.length > 3 ||
    new Set(plugin.starterPrompts).size !== plugin.starterPrompts.length ||
    plugin.starterPrompts.some(
      (prompt) =>
        asString(prompt) === undefined ||
        prompt.length > 128 ||
        prompt.includes("\n") ||
        prompt.includes("@"),
    )
  ) {
    errors.push(
      "listing.plugin.starterPrompts must contain at most three unique one-line prompts of at most 128 characters",
    );
  }

  if (asString(plugin.longDescription) !== undefined && plugin.longDescription.length > 1024) {
    errors.push("listing.plugin.longDescription exceeds the top-level description limit");
  }

  checkListingAssets(root, plugin, { isMapping, contrastRatio }, errors);

  if (!isMapping(listing.publisher) || asString(listing.publisher.legalName) === undefined) {
    errors.push("listing.publisher.legalName is required");
  } else {
    const privatePublisherFields = Object.keys(listing.publisher).filter(
      (key) => key !== "legalName",
    );

    if (privatePublisherFields.length > 0) {
      errors.push(
        `[PRV-001] listing.publisher contains private fields: ${privatePublisherFields.join(", ")}`,
      );
    }

    const authorName = packageAuthorName(readRepoPackage(root));

    if (!authorName || listing.publisher.legalName !== authorName) {
      errors.push("listing.publisher.legalName must match package.json author.name");
    }

    if (listing.plugin.developerName !== listing.publisher.legalName) {
      errors.push("listing.plugin.developerName must match listing.publisher.legalName");
    }
  }

  if ("availability" in listing) {
    errors.push("listing.availability is not a portal field; omit it");
  }

  const expectedNames = bundle.skills.map((entry) => entry.name);

  const listedNames = Array.isArray(listing.skills)
    ? listing.skills.map((entry) => entry.name)
    : [];

  if (JSON.stringify(listedNames) !== JSON.stringify(expectedNames)) {
    errors.push("listing.skills must match the ordered bundle membership");
  }

  for (const [index, entry] of bundle.skills.entries()) {
    const listed = listing.skills?.[index];

    if (!listed || listed.name !== entry.name) {
      continue;
    }

    if (
      !Array.isArray(listed.products) ||
      listed.products.some((product) => !["CHAT", "CODEX"].includes(product)) ||
      ![true, false].includes(listed.allowImplicitInvocation)
    ) {
      errors.push(`listing.skills.${entry.name} has invalid routing`);
    }

    if (!PORTAL_GLYPHS.includes(listed.portalGlyph) || listed.portalGlyph === "cursor") {
      errors.push(
        `listing.skills.${entry.name} portalGlyph must be a reviewed Apps Management glyph other than cursor`,
      );
    }

    errors.push(...validateOpenAiYaml(root, entry));

    try {
      const metadata = parseYaml(
        fs.readFileSync(path.join(root, entry.source, "agents", "openai.yaml"), "utf-8"),
      );

      if (
        JSON.stringify(metadata.policy?.products) !== JSON.stringify(listed.products) ||
        metadata.policy?.allow_implicit_invocation !== listed.allowImplicitInvocation
      ) {
        errors.push(`listing.skills.${entry.name} routing does not match agents/openai.yaml`);
      }
    } catch {
      // The detailed metadata error is emitted by validateOpenAiYaml.
    }

    const combinedIdentity = `${bundle.distributions.openaiPlugin}:${entry.name}`;

    if (combinedIdentity.length > 64) {
      errors.push(`combined OpenAI identity exceeds 64 characters: ${combinedIdentity}`);
    }
  }

  const portalGlyphs = Array.isArray(listing.skills)
    ? listing.skills.map((skill) => skill.portalGlyph).filter(Boolean)
    : [];

  if (new Set(portalGlyphs).size !== portalGlyphs.length) {
    errors.push("listing.skills portalGlyph values must be unique");
  }

  const serialized = JSON.stringify(listing);

  if (
    /(?:\/home\/(?!<)[^/\s]+\/|\/Users\/(?!<)[^/\s]+\/|BEGIN (?:RSA|OPENSSH) PRIVATE KEY|ghp_|(?:^|[^A-Za-z0-9])sk-[A-Za-z0-9])/u.test(
      serialized,
    )
  ) {
    errors.push("listing contains a private path, credential, or token-like value");
  }

  return { bundle, listing, errors: [...new Set(errors)] };
};

export { contrastRatio };
