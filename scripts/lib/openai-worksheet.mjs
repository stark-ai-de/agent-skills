import Ajv2020 from "ajv/dist/2020.js";
import { validateNonblankText } from "./openai-review-cases.mjs";

const validatePublisherObject = new Ajv2020().compile({ type: "object" });

const reviewSteps = (profile, repository, releaseSha) =>
  ({
    http: [
      "- For initial remote MCP review verify the stable public HTTPS endpoint, domain challenge, tool scan, exactly five positive and three negative cases, representative demo and current legal URLs.",
      "- Imported review cases are package-managed. Edit the source and upload a new ZIP; enter any reviewer credentials only in the secure portal form.",
      `- After publication, hosted tool changes use daily or manual scans and independent automated checks. Preserve compatibility with held live definitions; see [MCP updates](https://github.com/${repository}/blob/${releaseSha}/docs/publishing.md#mcp-updates-after-publication).`,
    ],
    none: ["- Skills-only plugins do not need MCP review cases or a demo recording."],
    stdio: [
      "- Confirm partner allowlisting for local MCP submissions, test the packaged server in a clean desktop installation, and follow the [desktop-only submission requirements](https://developers.openai.com/plugins/deploy/desktop-only).",
    ],
  })[profile?.transport ?? "none"];

const publicPublisher = function publicPublisher(listing) {
  const publisher = listing?.publisher;

  if (!validatePublisherObject(publisher)) {
    throw new Error("public OpenAI listing requires a publisher object");
  }

  const privateKeys = Object.keys(publisher).filter((key) => key !== "legalName");

  if (privateKeys.length > 0) {
    throw new Error(
      `public OpenAI listing contains private publisher fields: ${privateKeys.join(", ")}`,
    );
  }

  if (!validateNonblankText(publisher.legalName)) {
    throw new Error("public OpenAI listing requires publisher.legalName");
  }

  return publisher;
};

export const openAiIssueMarker = function openAiIssueMarker(pluginName, pluginVersion) {
  return `<!-- openai-plugin-release:${pluginName}@${pluginVersion} -->`;
};

const publicListingLines = (listing) => {
  const { plugin, publisher, releaseNotes, skills, submissionProfile } = listing;

  return [
    "## Public listing",
    "",
    `- Display name: ${plugin.displayName}`,
    `- Short description: ${plugin.shortDescription}`,
    `- Developer name: ${plugin.developerName}`,
    `- Category: ${plugin.category}`,
    `- Website: ${plugin.urls.website}`,
    `- Privacy: ${plugin.urls.privacyPolicy}`,
    `- Terms: ${plugin.urls.termsOfService}`,
    `- Support: ${plugin.urls.support}`,
    `- Security: ${plugin.urls.security}`,
    ...(submissionProfile?.listingUrl
      ? [`- ChatGPT plugin: ${submissionProfile.listingUrl}`]
      : [
          submissionProfile?.profile &&
          ["new-remote", "desktop-local"].includes(submissionProfile.profile)
            ? "- ChatGPT plugin: pending verified publication; retain the existing listing separately."
            : `- ChatGPT plugin: ${plugin.urls.chatgptPlugin}`,
        ]),
    `- Release notes: ${String(releaseNotes ?? "")
      .replaceAll(/\r?\n/gu, " ")
      .trim()}`,
    "",
    "## Capabilities",
    "",
    ...plugin.capabilities.map((capability) => `- ${capability}`),
    "",
    "## Starter prompts",
    "",
    ...plugin.starterPrompts.map((prompt, index) => `${index + 1}. ${prompt}`),
    "",
    "## Publisher",
    "",
    `- Legal identity: ${publisher.legalName}`,
    "",
    "## Bundled skill routing",
    "",
    ...skills.map(
      (skill) =>
        `- \`${skill.name}\`: ${skill.products.join(", ")}; implicit invocation ${skill.allowImplicitInvocation ? "enabled" : "disabled"}; portal glyph \`${skill.portalGlyph}\``,
    ),
    "",
  ];
};

const checklistLines = (openaiAssetName) => [
  "## Checklist",
  "",
  "- [ ] Confirm the successful exact-tag Post-release Evidence run before uploading anything.",
  `- [ ] Download the published \`${openaiAssetName}\` and verify its SHA-256 against this issue.`,
  "- [ ] Upload the exact archive to the OpenAI portal and review listing, skills, glyphs and logos.",
  "- [ ] Keep the current version published during review, then publish the approved replacement manually.",
  "- [ ] Verify public rendering, directory visibility and installation, then close this issue.",
  "",
  "Do not add credentials, cookies, customer data, or private reviewer messages to this issue;",
  "keep them in the private portal workflow.",
  "",
];

const routeLines = (profile, repository, releaseSha, firstPublicationUrl) => {
  const selected = profile ?? {};

  return [
    "## Portal asset handoff",
    "",
    "1. Verify the packaged skill icons. If the portal ignores package icon metadata, restore the reviewed portal glyph for each skill.",
    "2. Verify both Plugin Info logos against the packaged logo and logoDark images.",
    `3. Follow the [Composer icon handoff](${firstPublicationUrl}) to verify composerIcon and composerIconDark. Use manual restoration only for older archives or incomplete imports; do not use Plugin Info logos for these fields.`,
    "4. After propagation, verify light and dark rendering plus the public directory identity.",
    "",
    "## Route and transport",
    "",
    `- Selected profile: ${selected.profile ?? "existing-skills-only"}`,
    `- Transport: ${selected.transport ?? "none"}`,
    ...(selected.url ? [`- MCP endpoint: ${selected.url}`] : []),
    selected.listingUrl
      ? "- Update this existing listing using the specified profile and archive; do not create or migrate another listing."
      : "- Check A0 existing skills-only update first; use A1 only with confirmed migration permission, then B new remote, C allowlisted desktop, D direct-install bridge.",
    "- An in-progress review or repairable package, permission, DNS or service error does not trigger fallback. Resolve product review findings on the same route.",
    "- Keep private eligibility and portal observations in the maintainer workflow. Do not wait for support before an otherwise permitted new submission.",
    ...reviewSteps(profile, repository, releaseSha),
    "",
  ];
};

const releaseOptions = ({
  repository = "stark-ai-de/agent-skills",
  releaseSha = "release-commit",
  openaiAssetName = "openai.zip",
  openaiSha256 = "sha256-pending",
  ...options
} = {}) => ({ repository, releaseSha, openaiAssetName, openaiSha256, ...options });

export const renderOpenAiSubmissionChecklist = function renderOpenAiSubmissionChecklist(
  listing,
  options,
) {
  const { plugin } = listing;

  const {
    repository,
    releaseSha,
    openaiAssetName,
    openaiSha256,
    tag = `v${plugin.version ?? "0.0.0"}`,
    releaseUrl = `https://github.com/${repository}/releases/tag/${tag}`,
    openaiAssetUrl = `${releaseUrl}/download/openai.zip`,
    firstPublicationUrl = `https://github.com/${repository}/blob/${releaseSha}/docs/listing/openai/${plugin.name ?? "stark-ai-developer"}-first-publication.md#composer-icon-handoff`,
  } = releaseOptions(options);

  publicPublisher(listing);

  const lines = [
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
    ...publicListingLines(listing),
    ...routeLines(listing.submissionProfile, repository, releaseSha, firstPublicationUrl),
    ...checklistLines(openaiAssetName),
  ];

  return lines.join("\n");
};
