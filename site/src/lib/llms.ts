import { hostEntries as hosts } from "../../../scripts/lib/plugin-installation.mjs";
import { products } from "./product-catalog";
import { familyGuidePath, hostPath, productPath } from "./product-routes.mjs";
import type { CatalogSkill } from "./skill-catalog-types";
import { absoluteSiteUrl, toSeoDescription, withStarkAi } from "./site";
import { siteContent } from "./site-content";

const { PUBLIC_POLICY_PAGES, SITE_DESCRIPTION, SITE_TITLE } = siteContent;

const productLinks = () =>
  products.flatMap((product) => [
    `- [${product.displayName}](${absoluteSiteUrl(productPath(product.pluginId))}): ${product.summary}`,
    `- [${product.displayName} guide](${absoluteSiteUrl(familyGuidePath(product.family))}${product.profile === "new-remote" ? "#developer-tools" : ""}): Canonical instructions.`,
    ...(product.listingUrl === undefined
      ? []
      : [`- [View ${product.displayName} listing](${product.listingUrl}).`]),
  ]);

const documentationLinks = () => [
  `- [Documentation](${absoluteSiteUrl("/docs/")}): Setup, support and contributor guides.`,
  `- [Troubleshooting](${absoluteSiteUrl("/docs/troubleshooting/")}): Check installation and connections.`,
  "- [Focus Auto](https://focus-mcp.stark-ai.de/explorer/): Interactive decision tree.",
];

export const renderLlmsTxt = function renderLlmsTxt({
  skills,
}: {
  skills: CatalogSkill[];
}): string {
  const lines = [
    `# ${withStarkAi(SITE_TITLE)}`,
    "",
    `> ${withStarkAi(SITE_DESCRIPTION)}`,
    "",
    "This GitHub Pages catalog is generated from repository SKILL.md files. Public skills are installable. Incubator candidates are omitted here because they are not promoted.",
    "",
    "## Catalog",
    "",
    `- [Catalog home](${absoluteSiteUrl("/")}): Compare plugins by task and choose a supported host.`,
    `- [Public skills](${absoluteSiteUrl("/skills/")}): Promoted, installable Agent Skills.`,
    `- [Plugins](${absoluteSiteUrl("/plugins/")}): Compare products and distributions.`,
    `- [Install](${absoluteSiteUrl("/install/")}): Choose a host.`,
    `- [Agent Memory](${absoluteSiteUrl("/collections/agent-memory/")}): Explore search, code relationships, project memory and sources. Install one or all four skills in Pi.`,
    ...documentationLinks(),
    ...productLinks(),
    ...hosts.map(
      ([host, label]) => `- [Install with ${label}](${absoluteSiteUrl(hostPath(host))})`,
    ),
    `- [Support](${absoluteSiteUrl("/support/")}): Install help and issue reporting.`,
    "",
    "## Public skills",
    "",
    ...skills.map(
      (skill) =>
        `- [${skill.title}](${absoluteSiteUrl(`/skills/${skill.name}/`)}): ${toSeoDescription(skill.summary)}`,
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
