import { openAiIdentityFromSource } from "./openai-listing-identity.mjs";

const checkReleaseProfiles = (source, errors) => {
  if (source.openai?.releaseProfiles) {
    const profiles = source.openai.releaseProfiles.map((profile) =>
      openAiIdentityFromSource(source, profile),
    );

    if (
      new Set(profiles.map((profile) => profile.pluginId)).size !== profiles.length ||
      new Set(profiles.map((profile) => profile.listingUrl)).size !== profiles.length ||
      profiles.some((profile) => !profile.listingUrl)
    ) {
      errors.push(
        "[REL-001] release profiles must have distinct plugin identities and portal targets",
      );
    }
  }
};

export const releaseDescriptorErrors = (source) => {
  const errors = [];
  const openai = openAiIdentityFromSource(source);

  checkReleaseProfiles(source, errors);

  const expectedArchive = openai.archive;

  if (source.outputs.openaiArchive !== expectedArchive) {
    errors.push(
      `[REL-001] outputs.openaiArchive must equal ${expectedArchive} for the declared identity`,
    );
  }

  if (source.listingId !== source.pluginId) {
    errors.push("[REL-001] listingId must equal pluginId for the v1 one-listing strategy");
  }

  if (
    source.distributions.portablePlugin !== source.pluginId ||
    source.distributions.openaiPlugin !== openai.pluginId
  ) {
    errors.push("[BND-001] distribution plugin ids must match pluginId");
  }

  return errors;
};
