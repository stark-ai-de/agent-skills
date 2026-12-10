import { asString } from "./openai-directory-skill-records.mjs";
import { directoryReleaseFields } from "./openai-directory-release-fields.mjs";

const asArray = (value) => (Array.isArray(value) ? value : undefined);

const normalizeHexColor = function normalizeHexColor(value) {
  return asString(value)?.toLowerCase();
};

export const pluginIdentityFromListing = function pluginIdentityFromListing(listing) {
  const plugin = listing?.plugin ?? {};

  return {
    name: asString(plugin.name),
    version: asString(plugin.version),
    displayName: asString(plugin.displayName),
    developerName: asString(plugin.developerName),
    category: asString(plugin.category),
    capabilities: asArray(plugin.capabilities),
    starterPrompts: asArray(plugin.starterPrompts),
    websiteURL: asString(plugin.urls?.website),
    privacyPolicyURL: asString(plugin.urls?.privacyPolicy),
    termsOfServiceURL: asString(plugin.urls?.termsOfService),
    brandColor: normalizeHexColor(plugin.brandColors?.light),
  };
};

export const packageIdentityFromDirectoryDocument = function packageIdentityFromDirectoryDocument(
  document,
) {
  const fields = directoryReleaseFields(document);
  const { release = {}, iface = {}, skillRecords, skillsOnly } = fields;
  const documentFields = document ?? {};

  return {
    id: asString(documentFields.id),
    name: asString(documentFields.name),
    status: asString(documentFields.status),
    version: asString(release.version),
    displayName: asString(release.display_name),
    developerName: asString(iface.developer_name),
    category: asString(iface.category),
    capabilities: Array.isArray(iface.capabilities) ? iface.capabilities : undefined,
    starterPrompts: Array.isArray(iface.default_prompts) ? iface.default_prompts : undefined,
    websiteURL: asString(iface.website_url),
    privacyPolicyURL: asString(iface.privacy_policy_url),
    termsOfServiceURL: asString(iface.terms_of_service_url),
    brandColor: normalizeHexColor(iface.brand_color),
    skillRecords,
    skillsOnly,
  };
};

export const sanitizeDirectoryDocument = function sanitizeDirectoryDocument(document) {
  const identity = packageIdentityFromDirectoryDocument(document);

  return {
    id: identity.id,
    name: identity.name,
    status: identity.status,
    version: identity.version,
    displayName: identity.displayName,
    developerName: identity.developerName,
    category: identity.category,
    capabilities: identity.capabilities,
    starterPrompts: identity.starterPrompts,
    websiteURL: identity.websiteURL,
    privacyPolicyURL: identity.privacyPolicyURL,
    termsOfServiceURL: identity.termsOfServiceURL,
    brandColor: identity.brandColor,
    skillRecords: identity.skillRecords,
    skillsOnly: identity.skillsOnly,
  };
};
