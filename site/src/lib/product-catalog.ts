import { readFileSync } from "node:fs";
import path from "node:path";
import { loadPluginCatalog } from "../../../scripts/lib/plugin-catalog.mjs";
import { installHosts } from "../../../scripts/lib/plugin-installation.mjs";
import { renderGuideMarkdown } from "./guide-markdown.mjs";
import { contributorGuides, familyGuidePath, rebaseCatalogLink } from "./product-routes.mjs";
import { findRepoRoot } from "./repo-root";
import { repoTreeUrl, repoUrl } from "./repository-links";
import { SITE_BASE_PATH } from "./site-build.mjs";

const root = findRepoRoot();

export const catalog = loadPluginCatalog(root);
export const products = catalog.flatMap(({ identities }) => identities);
export type Product = (typeof products)[number];

const guideRoutes = Object.fromEntries([
  ...catalog.map(({ guidePath, family }) => [guidePath, familyGuidePath(family)]),
  ...Object.entries(contributorGuides).map(([key, [, source]]) => [
    source,
    `/docs/contributing/${key}/`,
  ]),
  ["plugin-sources/stark-ai-developer/docs/local-ssh.md", "/plugins/stark-ai-developer/ssh/"],
]);

export const catalogLink = (href: string) => rebaseCatalogLink(href, SITE_BASE_PATH);

export const renderProductGuide = ({
  guidePath,
  sectionId,
  idPrefix,
}: {
  guidePath: string;
  sectionId?: string;
  idPrefix?: string;
}) =>
  renderGuideMarkdown(readFileSync(path.join(root, guidePath), "utf8"), {
    guidePath,
    sectionId,
    idPrefix,
    guideRoutes,
    siteRoute: catalogLink,
    repoLink: (file: string) => (file.endsWith("/") ? repoTreeUrl(file) : repoUrl(file)),
  });

export const hosts = Object.entries(installHosts);
