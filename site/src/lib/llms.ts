import type { StarkAiDeveloperListing } from "./plugin-listing";
import type { CatalogSkill } from "./skill-catalog-types";
import { absoluteSiteUrl, toSeoDescription, withStarkAi } from "./site";
import { siteContent } from "./site-content";

const { PUBLIC_POLICY_PAGES, SITE_DESCRIPTION, SITE_TITLE } = siteContent;

export const renderLlmsTxt = function renderLlmsTxt({
  listing,
  skills,
}: {
  listing: StarkAiDeveloperListing;
  skills: CatalogSkill[];
}): string {
  const pluginName = withStarkAi(listing.plugin.displayName);

  const lines = [
    `# ${withStarkAi(SITE_TITLE)}`,
    "",
    `> ${withStarkAi(SITE_DESCRIPTION)}`,
    "",
    "This GitHub Pages catalog is generated from repository SKILL.md files. Public skills are installable. Incubator candidates are omitted here because they are not promoted.",
    "",
    "## Catalog",
    "",
    `- [Catalog home](${absoluteSiteUrl("/")}): Public skills, plugin, and incubator overview.`,
    `- [Public skills](${absoluteSiteUrl("/skills/")}): Promoted, installable Agent Skills.`,
    `- [${pluginName}](${listing.plugin.urls.website}): Skills-only Codex and ChatGPT plugin.`,
    `- [ChatGPT plugin](${listing.plugin.urls.chatgptPlugin}): Install ${pluginName} in ChatGPT.`,
    `- [Support](${absoluteSiteUrl("/support/")}): Install help and issue reporting.`,
    "",
    "## Public skills",
    "",
    ...skills.map(
      (skill) =>
        `- [${skill.title}](${absoluteSiteUrl(`/skills/${skill.name}/`)}): ${toSeoDescription(skill.description)}`,
    ),
    "",
    "## Skill sources",
    "",
    ...skills.map(
      (skill) =>
        `- [${skill.name} SKILL.md](${skill.sourceUrl}): Canonical Markdown source for ${skill.title}.`,
    ),
    "",
    "## Policies",
    "",
    ...PUBLIC_POLICY_PAGES.map(
      (page) =>
        `- [${page.label}](${absoluteSiteUrl(page.path)}): Catalog ${page.label.toLowerCase()} page.`,
    ),
    "",
  ];

  return lines.join("\n");
};
