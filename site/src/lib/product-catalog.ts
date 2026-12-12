import { readFileSync } from "node:fs";
import path from "node:path";
import { loadPluginCatalog } from "../../../scripts/lib/plugin-catalog.mjs";
import { renderGuideMarkdown } from "./guide-markdown.mjs";
import {
  contributorGuides,
  familyGuidePath,
  productPath,
  hostPath,
  rebaseCatalogLink,
} from "./product-routes.mjs";
import { hostEntries } from "../../../scripts/lib/plugin-installation.mjs";
import { siteContent } from "./site-content";
import { findRepoRoot } from "./repo-root";
import { repoAssetUrl, repoTreeUrl, repoUrl } from "./repository-links";
import { SITE_BASE_PATH } from "./site-build.mjs";

const root = findRepoRoot();

const summaries = new Map([
  [
    "stark-ai-developer",
    "Plan features, review code and maintain repositories with skills for architecture, code quality, diagrams and project memory.",
  ],
  [
    "stark-ai-developer-tools",
    "Use engineering skills with a remote service that checks the skill and plugin metadata you choose to share.",
  ],
  [
    "stark-ai-focus",
    "Adapt ChatGPT replies to your reading preferences, turn on Bionic Reading or open a selected passage in Reader.",
  ],
  [
    "stark-ai-ads",
    "Inspect campaigns, review reports and prepare changes for a connected OpenAI Ads account with the Advertiser API.",
  ],
]);

export const catalog = loadPluginCatalog(root).map((family) => ({
  ...family,
  identities: family.identities.map((product) => ({
    ...product,
    summary: summaries.get(product.pluginId) ?? product.shortDescription,
  })),
}));

export const products = catalog.flatMap(({ identities }) => identities);

export type Product = (typeof products)[number];

const guideRoutes = new Map<string, string>([
  ["plugin-sources/stark-ai-developer/docs/local-ssh.md", "/plugins/stark-ai-developer/ssh/"],
]);

for (const { guidePath, family } of catalog) {
  guideRoutes.set(guidePath, familyGuidePath(family));
}

for (const [key, [, source]] of Object.entries(contributorGuides)) {
  guideRoutes.set(source, `/docs/contributing/${key}/`);
}

const routes = new Set([
  "/",
  "/plugins/",
  "/skills/",
  "/incubator/",
  "/docs/",
  "/install/",
  "/docs/contributing/",
  "/docs/plugins-and-skills/",
  "/docs/troubleshooting/",
  "/plugins/stark-ai-focus/modi/",
  ...guideRoutes.values(),
  ...products.map(({ pluginId }) => productPath(pluginId)),
  ...hostEntries.map(([host]) => hostPath(host)),
  ...siteContent.PUBLIC_POLICY_PAGES.map(({ path: route }) => route),
]);

export const catalogLink = (href: string) => rebaseCatalogLink(href, SITE_BASE_PATH, routes);

export const renderProductGuide = ({
  guidePath,
  headings,
  sectionId,
  idPrefix,
}: {
  guidePath: string;
  headings?: { id: string; text: string }[];
  sectionId?: string;
  idPrefix?: string;
}) =>
  renderGuideMarkdown(readFileSync(path.join(root, guidePath), "utf-8"), {
    guidePath,
    headings,
    sectionId,
    idPrefix,
    guideRoutes,
    siteRoute: catalogLink,
    assetLink: repoAssetUrl,
    repoLink: (file: string) => (file.endsWith("/") ? repoTreeUrl(file) : repoUrl(file)),
  });
