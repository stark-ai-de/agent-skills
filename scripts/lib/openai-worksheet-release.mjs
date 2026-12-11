export const openAiIssueMarker = function openAiIssueMarker(pluginName, pluginVersion) {
  return `<!-- openai-plugin-release:${pluginName}@${pluginVersion} -->`;
};

export const releaseDetails = (
  plugin,
  { tag, releaseUrl, releaseSha, openaiAssetName, openaiAssetUrl, openaiSha256 },
) => [
  openAiIssueMarker(plugin.name, plugin.version),
  `# Release OpenAI Plugin: ${plugin.displayName}`,
  "",
  "This issue is the public handoff for an update prepared from a published GitHub release.",
  "Complete the checklist manually and close the issue after publication.",
  "It confirms the GitHub release only; it does not assert an OpenAI upload, approval, or public portal state.",
  "",
  "## Release",
  "",
  `- Package name: \`${plugin.name}\``,
  `- Version: \`${plugin.version}\``,
  `- Release: [${tag}](${releaseUrl})`,
  `- Source commit: \`${releaseSha}\``,
  `- OpenAI archive: [${openaiAssetName}](${openaiAssetUrl})`,
  `- OpenAI archive SHA-256: \`${openaiSha256}\``,
  "",
];

const focusHandoffEvidence = (plugin, { repository, releaseSha }) =>
  plugin.name === "stark-ai-focus"
    ? [
        "## Focus service and native evidence",
        "",
        `Complete the [Focus release checklist](https://github.com/${repository}/blob/${releaseSha}/docs/listing/openai/stark-ai-focus.md#first-public-release) before portal upload. Record the following observations for the exact ZIP and SHA-256 above; packaging does not establish them.`,
        "",
        "- [ ] Record the qualified HTTPS endpoint, deployment URL and ID, service version and source revision. Attach the Git deployment observations or signed service deployment receipt for the chosen hosting path, including the service digest when applicable and compatible rollback evidence.",
        "- [ ] Record the formatter version, Reader resource URI and digests, tool-schema version and negotiated protocol/SDK versions for that deployment.",
        "- [ ] Link dated Chat and Work observations, including host versions, for that same ZIP and deployment. Verify both tools, Reader controls and supported fallbacks.",
        "- [ ] Record authorized upload, approval and publication separately; the GitHub release does not establish any of these portal stages.",
        "",
      ]
    : [];

export const renderOpenAiPackageHandoff = (plugin, release) =>
  [
    ...releaseDetails(plugin, release),
    ...focusHandoffEvidence(plugin, release),
    "## Publish in OpenAI",
    "",
    "- Download the linked ZIP and check its SHA-256.",
    `- Upload that ZIP to the existing ${plugin.displayName} listing in the OpenAI portal.`,
    "- Close this issue after publication.",
    "",
  ].join("\n");
