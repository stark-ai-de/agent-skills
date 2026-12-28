import { hostEntries as hosts } from "../../../scripts/lib/plugin-installation.mjs";
import { products } from "./product-catalog";
import { markdownPath } from "./discovery-routes.mjs";
import { familyGuidePath, hostPath, productPath } from "./product-routes.mjs";
import type { CatalogSkill } from "./skill-catalog-types";
import { absoluteSiteUrl, toSeoDescription, withStarkAi } from "./site";
import { siteContent } from "./site-content";

const { PUBLIC_POLICY_PAGES, RELATED_STARK_AI_SITES, SITE_DESCRIPTION, SITE_TITLE } = siteContent;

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

const markdownLinks = (skills: CatalogSkill[]) =>
  [
    ["/", "Catalog overview"],
    ["/plugins/", "Plugins"],
    ["/skills/", "Public skills"],
    ["/install/", "Installation"],
    ...products.map((product) => [productPath(product.pluginId), product.displayName]),
    ...skills.map((skill) => [`/skills/${skill.name}/`, skill.title]),
    ...hosts.map(([host, label]) => [hostPath(host), `Install with ${label}`]),
  ].map(
    ([page, label]) =>
      `- [${label}](${absoluteSiteUrl(markdownPath(page) ?? page)}): Markdown view.`,
  );

const siteLinks = () => [
  "## Policies",
  "",
  ...PUBLIC_POLICY_PAGES.map(
    (page) =>
      `- [${page.label}](${absoluteSiteUrl(page.path)}): Catalog ${page.label.toLowerCase()} page.`,
  ),
  "",
  "## Optional",
  "",
  ...RELATED_STARK_AI_SITES.map(
    ({ label, url, description }) => `- [${label}](${url}): ${description}`,
  ),
  "",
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
    "## Markdown views",
    "",
    ...markdownLinks(skills),
    "",
    ...siteLinks(),
  ];

  return lines.join("\n");
};
