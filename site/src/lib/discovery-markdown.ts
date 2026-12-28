import path from "node:path";
import { hostEntries, installHosts } from "../../../scripts/lib/plugin-installation.mjs";
import { discoveryCatalog } from "./discovery-catalog";
import type { DiscoveryEntry } from "./discovery-catalog";
import { products } from "./product-catalog";
import type { Product } from "./product-catalog";
import { familyGuidePath, hostPath } from "./product-routes.mjs";
import type { CatalogSkill } from "./skill-catalog-types";
import { normalizeSkillMarkdown } from "./skill-markdown";
import { absoluteSiteUrl } from "./site";
import { siteContent } from "./site-content";

const entryLink = (entry: DiscoveryEntry) => `- [${entry.name}](${entry.url}): ${entry.summary}`;

const installLinks = (entry: DiscoveryEntry) =>
  entry.installations.map(({ host, url }) => `- [${host} installation](${url})`).join("\n");

const markdown = (title: string, url: string, ...sections: string[]) =>
  [`# ${title}`, ...sections, `[Catalog page](${url})`, ""].join("\n\n");

const productDocument = function productDocument(product: Product, entry: DiscoveryEntry) {
  const guide = absoluteSiteUrl(familyGuidePath(product.family));
  const section = product.profile === "new-remote" ? "#developer-tools" : "";

  return markdown(
    entry.name,
    entry.url,
    product.description,
    `## Installation\n\n${installLinks(entry)}`,
    `[User guide](${guide}${section})`,
    ...(product.listingUrl !== undefined && product.listingUrl !== ""
      ? [`[Plugin listing](${product.listingUrl})`]
      : []),
  );
};

const piInstructions =
  "From a trusted Linux or WSL project root, check for duplicate skills and save local edits. Choose **Project** and confirm the destination is `.pi/skills/`. Restart Pi and verify the loaded paths.";

const skillDocument = function skillDocument(skill: CatalogSkill, entry: DiscoveryEntry) {
  const commands = skill.installCommands.map(({ host, command, globalCommand }) => {
    const note = host === "pi" ? `${piInstructions}\n\n` : "";
    const block = `### ${installHosts[host]}\n\n${note}    ${command}`;

    return globalCommand !== undefined && globalCommand !== ""
      ? `${block}\n\nGlobal installation\n\n    ${globalCommand}`
      : block;
  });

  return markdown(
    entry.name,
    entry.url,
    skill.description,
    `## Installation\n\n${installLinks(entry)}`,
    ...commands,
    normalizeSkillMarkdown(skill.body, path.posix.dirname(skill.sourcePath)).trim(),
    `[Source SKILL.md](${skill.sourceUrl})`,
  );
};

const hostDocuments = (entries: DiscoveryEntry[]) =>
  hostEntries.map(([id, name]) => {
    const url = absoluteSiteUrl(hostPath(id));

    const links = entries.flatMap((entry) =>
      entry.installations
        .filter(({ host }) => host === name)
        .map((route) => `- [${entry.name} installation](${route.url}): ${entry.summary}`),
    );

    return {
      slug: `install/${id}`,
      body: markdown(
        `Install with ${name}`,
        url,
        ...(id === "pi" ? [piInstructions] : []),
        links.join("\n"),
      ),
    };
  });

const requireEntry = (byId: ReadonlyMap<string, DiscoveryEntry>, key: string) => {
  const entry = byId.get(key);

  if (!entry) {
    throw new Error(`Missing discovery entry ${key}`);
  }

  return entry;
};

export const discoveryMarkdown = function discoveryMarkdown(skills: readonly CatalogSkill[]) {
  const entries = discoveryCatalog(skills);
  const byId = new Map(entries.map((entry) => [`${entry.kind}/${entry.id}`, entry]));

  const pluginLinks = entries
    .filter(({ kind }) => kind === "plugin")
    .map(entryLink)
    .join("\n");

  const skillLinks = entries
    .filter(({ kind }) => kind === "skill")
    .map(entryLink)
    .join("\n");

  const hostLinks = hostEntries
    .map(([id, name]) => `- [${name}](${absoluteSiteUrl(hostPath(id))})`)
    .join("\n");

  return [
    {
      slug: "index",
      body: markdown(
        siteContent.SITE_TITLE,
        absoluteSiteUrl("/"),
        siteContent.SITE_DESCRIPTION,
        `## Plugins\n\n${pluginLinks}`,
        `## Install by host\n\n${hostLinks}`,
        `[Browse all public skills](${absoluteSiteUrl("/skills/")})`,
      ),
    },
    { slug: "plugins/index", body: markdown("Plugins", absoluteSiteUrl("/plugins/"), pluginLinks) },
    {
      slug: "skills/index",
      body: markdown("Public Agent Skills", absoluteSiteUrl("/skills/"), skillLinks),
    },
    {
      slug: "install/index",
      body: markdown("Install Agent Skills and plugins", absoluteSiteUrl("/install/"), hostLinks),
    },
    ...products.map((product) => ({
      slug: `plugins/${product.pluginId}`,
      body: productDocument(product, requireEntry(byId, `plugin/${product.pluginId}`)),
    })),
    ...skills.map((skill) => ({
      slug: `skills/${skill.name}`,
      body: skillDocument(skill, requireEntry(byId, `skill/${skill.name}`)),
    })),
    ...hostDocuments(entries),
  ];
};
