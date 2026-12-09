import { pluginIdentity } from "./release-descriptor.mjs";
import { packageAuthorName, readRepoPackage } from "./release-package-metadata.mjs";
import { validateReadmeListingShield } from "./openai-listing-assets.mjs";

const isText = (value) => Object(value) !== value && String(value) === value;

const checkReleaseDescriptor = ({ root, plugin, bundle, identity }, errors) => {
  if (plugin.version !== identity.version) {
    errors.push("[REL-001] listing.plugin.version must match the release descriptor");
  }

  if (isText(plugin.version)) {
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
};

export const checkListingIdentity = ({ root, plugin, bundle }, errors) => {
  // The base listing is anchored to listingId below; projections apply the selected OpenAI identity.

  let identity;

  try {
    identity = pluginIdentity(root);
  } catch (error) {
    errors.push(error.message);
  }

  if (identity) {
    checkReleaseDescriptor({ root, plugin, bundle, identity }, errors);
  }
};

export const checkPublisher = (root, listing, isMapping, errors) => {
  if (!isMapping(listing.publisher) || !isText(listing.publisher.legalName)) {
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
};
