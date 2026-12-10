import { asString } from "./openai-directory-skill-records.mjs";
import { validatePngAsset } from "./openai-listing-assets.mjs";
import { validateUrl } from "./openai-listing-url.mjs";

const SAFE_HEX = /^#[0-9A-Fa-f]{6}$/u;

const hasText = (value) =>
  Object(value) !== value && String(value) === value && value.trim().length > 0;

const checkUrls = (plugin, errors) => {
  for (const [key, value] of Object.entries(plugin.urls ?? {})) {
    validateUrl(value, `listing.plugin.urls.${key}`, errors);
  }

  for (const requiredUrl of [
    "website",
    "privacyPolicy",
    "termsOfService",
    "support",
    "security",
    "chatgptPlugin",
  ]) {
    if (!plugin.urls?.[requiredUrl]) {
      errors.push(`listing.plugin.urls.${requiredUrl} is required`);
    }
  }
};

const checkColors = (plugin, { isMapping, contrastRatio }, errors) => {
  if (
    !isMapping(plugin.brandColors) ||
    !SAFE_HEX.test(plugin.brandColors.light) ||
    !SAFE_HEX.test(plugin.brandColors.dark)
  ) {
    errors.push("listing.plugin.brandColors must contain six-digit light and dark hex values");
  } else {
    if (contrastRatio(plugin.brandColors.light, "#FFFFFF") < 2) {
      errors.push("listing.plugin.brandColors.light does not meet white contrast");
    }

    if (contrastRatio(plugin.brandColors.dark, "#212121") < 2) {
      errors.push("listing.plugin.brandColors.dark does not meet dark contrast");
    }
  }
};

export const checkListingAssets = (root, plugin, { isMapping, contrastRatio }, errors) => {
  checkUrls(plugin, errors);
  checkColors(plugin, { isMapping, contrastRatio }, errors);

  const assets = isMapping(plugin.assets) ? plugin.assets : {};

  for (const requiredAsset of ["logo", "composerIcon"]) {
    if (!hasText(assets[requiredAsset])) {
      errors.push(`listing.plugin.assets.${requiredAsset} is required`);
    }
  }

  for (const [label, asset] of Object.entries(assets)) {
    validatePngAsset(root, asset, `listing.plugin.assets.${label}`, errors);
  }
};

export const checkListingTextLengths = (plugin, errors) => {
  for (const [field, maximum] of [
    ["displayName", 30],
    ["shortDescription", 30],
    ["longDescription", 4000],
    ["developerName", 80],
  ]) {
    const value = plugin[field];

    if (Object(value) === value || String(value) !== value || value.length > maximum) {
      errors.push(`listing.plugin.${field} must be at most ${maximum} characters`);
    }
  }
};

export const checkGermanTranslation = (translations, isMapping, errors) => {
  const german = isMapping(translations) ? translations["de-DE"] : null;

  if (
    !isMapping(german) ||
    ![
      [german.subtitle, 30],
      [german.description, 4000],
    ].every(([value, maximum]) => hasText(value) && value.length <= maximum)
  ) {
    errors.push("listing.mcpSubmission.publication.translations.de-DE is invalid");
  }
};

const checkStarterPrompts = (plugin, errors) => {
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
};

export const checkListingPromptsAndCapabilities = (plugin, errors) => {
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

  checkStarterPrompts(plugin, errors);

  if (asString(plugin.longDescription) !== undefined && plugin.longDescription.length > 1024) {
    errors.push("listing.plugin.longDescription exceeds the top-level description limit");
  }
};
