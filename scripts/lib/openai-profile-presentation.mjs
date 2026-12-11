export const listingForOpenAiIdentity = function listingForOpenAiIdentity(listing, profile) {
  const selected = structuredClone(listing);
  selected.canonicalPluginName = listing.plugin.name;
  selected.submissionProfile = profile;

  if (profile.pluginId !== "stark-ai-developer-tools" || profile.transport !== "http") {
    delete selected.mcpSubmission;
  }

  if (profile.transport !== "none") {
    if (selected.mcpSubmission?.publication?.release_notes) {
      selected.releaseNotes = selected.mcpSubmission.publication.release_notes;
    }

    Object.assign(selected.plugin, {
      name: profile.pluginId,
      version: profile.version,
      displayName: profile.displayName,
      shortDescription: "Skills and metadata checks",
      longDescription: profile.description,
      capabilities: ["Reviewed developer workflows", "Skill and plugin metadata validation"],
      starterPrompts: [
        "Validate the skill metadata I provide",
        "Check the plugin manifest I provide",
      ],
    });
  }

  return selected;
};
