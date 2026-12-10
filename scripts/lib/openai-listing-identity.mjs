/** OpenAI identities remain owned by the canonical source, independently of portable identity. */
const profileForIdentity = (source, profileId) => {
  const profile = source.openai?.profiles?.[profileId];

  if (profile) {
    return profile;
  }

  if (profileId === "existing-skills-only") {
    return { transport: "none" };
  }

  throw new Error(`Unknown OpenAI profile: ${profileId}`);
};

const optionalMetadata = ({ url, listingUrl, description }) => ({
  ...(url && { url }),
  ...(listingUrl && { listingUrl }),
  ...(description && { description }),
});

export const openAiIdentityFromSource = function openAiIdentityFromSource(
  source,
  profileId = source.openai?.activeProfile ?? "existing-skills-only",
) {
  const profile = profileForIdentity(source, profileId);
  const pluginId = profile.pluginId ?? source.pluginId;
  const version = profile.version ?? source.version;

  return {
    profile: profileId,
    pluginId,
    version,
    displayName: profile.displayName ?? source.displayName,
    transport: profile.transport,
    ...optionalMetadata(profile),
    archive: `dist/openai/${pluginId}-${version}.zip`,
  };
};
