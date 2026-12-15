import rootManifest from "../../package.json" with { type: "json" };
import { piSkillRoutes } from "../../scripts/lib/agent-memory.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { SITE_ORIGIN, SITE_BASE_PATH, SITE_BUILD } from "../src/lib/site-build.mjs";
import { assert, distRoot, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached } from "./seo-html.mjs";
import { validateSiteReference } from "./seo-references.mjs";
import { collectSitemapPageUrls, validateSitemapCoverage } from "./seo-sitemap.mjs";
import { validateHtmlPage } from "./seo-page.mjs";

import {
  githubRepositorySlug,
  listingArtifactPaths,
  listingIdentityFromSource,
} from "../../scripts/lib/listing-identity.mjs";

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;
const isString = new Ajv2020().compile({ type: "string" });
const LOOPLATCH_URL = "https://loop-latch-opal.vercel.app/";
const { dirname } = import.meta;
const siteRoot = path.resolve(dirname, "..");
const repoRoot = path.resolve(siteRoot, "..");

const pluginSource = JSON.parse(
  readFileSync(path.join(repoRoot, "plugins/stark-ai-developer.source.json"), "utf-8"),
);

const listingRelativePath = listingArtifactPaths(listingIdentityFromSource(pluginSource)).listing;
const listingSource = JSON.parse(readFileSync(path.join(repoRoot, listingRelativePath), "utf-8"));

const walkHtmlFiles = function walkHtmlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return walkHtmlFiles(entryPath);
    }

    return entry.isFile() && (entry.name === "index.html" || entry.name === "404.html")
      ? [entryPath]
      : [];
  });
};

const walkSkillFiles = function walkSkillFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return walkSkillFiles(entryPath);
    }

    return entry.isFile() && entry.name === "SKILL.md" ? [entryPath] : [];
  });
};

const validateManifest = function validateManifest() {
  const manifestPath = path.join(distRoot, "site.webmanifest");
  assert(existsSync(manifestPath), "site.webmanifest was not generated.");

  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

  for (const key of ["start_url", "scope", "id"]) {
    assert(
      isString(manifest[key]) && manifest[key].startsWith(`${SITE_BASE_PATH}/`),
      `site.webmanifest: ${key} must be inside ${SITE_BASE_PATH}/`,
    );
  }

  assert(Array.isArray(manifest.icons), "site.webmanifest: icons must be an array.");
  const iconSizes = new Set(manifest.icons.map((icon) => icon.sizes));
  assert(iconSizes.has("192x192"), "site.webmanifest: missing 192x192 icon.");
  assert(iconSizes.has("512x512"), "site.webmanifest: missing 512x512 icon.");

  for (const icon of manifest.icons) {
    assert(isString(icon.src), "site.webmanifest: icon is missing src.");
    validateSiteReference(icon.src, manifestPath, `site.webmanifest: icon ${icon.src}`);
  }
};

const validateCatalogCoverage = function validateCatalogCoverage() {
  for (const [sourceRoot, routeRoot] of [
    ["skills", "skills"],
    ["incubator/skills", "incubator"],
  ]) {
    const sourceDirectory = path.join(repoRoot, sourceRoot);

    for (const skillFile of walkSkillFiles(sourceDirectory)) {
      const skillName = path.basename(path.dirname(skillFile));
      const generatedPage = path.join(distRoot, routeRoot, skillName, "index.html");
      assert(
        existsSync(generatedPage),
        `${sourceRoot}/${skillName}: missing generated catalog page ${routeRoot}/${skillName}/`,
      );
    }
  }
};

const copyCommands = (route) =>
  getTags(readCached(path.join(distRoot, route, "index.html")), "button").map(
    (button) => button["data-copy-command"],
  );

const validatePiInstallations = function validatePiInstallations() {
  const catalog = copyCommands("skills").filter((command) => command?.includes("-a pi"));
  const collection = copyCommands("collections/agent-memory");
  const installs = copyCommands("install/pi");
  const names = piSkillRoutes.map(({ skill }) => skill);
  const repo = githubRepositorySlug(rootManifest.repository);
  const expected = (skills) => `npx skills@1.5.23 add ${repo} --skill ${skills} -a pi --copy`;

  assert(names.length === 4 && new Set(names).size === 4, "Expected four distinct Pi skills");
  assert(collection.includes(expected(names.join(" "))), "Incorrect Agent Memory install command");
  assert(catalog.length === names.length, "Expected one Pi catalog command per skill");

  for (const skill of names) {
    const command = expected(skill);
    assert(catalog.includes(command), `Missing Pi catalog command for ${skill}`);
    assert(installs.includes(command), `Missing Pi setup command for ${skill}`);
    assert(
      copyCommands(`skills/${skill}`).includes(command),
      `Missing Pi detail command for ${skill}`,
    );
  }
};

const validateLoopLatchBacklinks = function validateLoopLatchBacklinks(htmlFiles) {
  for (const htmlFile of htmlFiles) {
    const links = getTags(readCached(htmlFile), "a").filter(({ href }) => href === LOOPLATCH_URL);
    assert(links.length > 0, `${normalizeRelativePath(htmlFile)}: missing LoopLatch backlink`);

    for (const link of links) {
      assert(
        !/(?:^|\s)(?:nofollow|sponsored)(?:\s|$)/iu.test(link.rel ?? ""),
        `${normalizeRelativePath(htmlFile)}: LoopLatch backlink must be followable`,
      );
    }
  }

  const homePath = path.join(distRoot, "index.html");
  const homeLinks = getTags(readCached(homePath), "a").filter(({ href }) => href === LOOPLATCH_URL);
  assert(homeLinks.length >= 2, "index.html must include contextual and sitewide LoopLatch links");
};

const validateLlmsTxt = function validateLlmsTxt() {
  const llmsPath = path.join(distRoot, "llms.txt");
  assert(existsSync(llmsPath), "llms.txt was not generated.");

  const content = readFileSync(llmsPath, "utf-8");
  const pluginWebsiteUrl = listingSource.plugin?.urls?.website;
  const chatgptPluginUrl = listingSource.plugin?.urls?.chatgptPlugin;
  assert(content.startsWith("# "), "llms.txt must start with an H1.");
  assert(!content.includes("/incubator/"), "llms.txt must not list incubator pages.");
  assert(
    isString(pluginWebsiteUrl) && pluginWebsiteUrl.length > 0,
    "listing source missing plugin website URL",
  );
  assert(content.includes(pluginWebsiteUrl), "llms.txt missing plugin URL");
  assert(
    isString(chatgptPluginUrl) && chatgptPluginUrl.length > 0,
    "listing source missing ChatGPT plugin URL",
  );
  assert(content.includes(chatgptPluginUrl), "llms.txt missing ChatGPT plugin URL");

  for (const skillFile of walkSkillFiles(path.join(repoRoot, "skills"))) {
    const skillName = path.basename(path.dirname(skillFile));
    assert(
      content.includes(`${SITE_URL_PREFIX}skills/${skillName}/`),
      `llms.txt missing public skill ${skillName}`,
    );
  }
};

assert(existsSync(distRoot), "site/dist does not exist. Run astro build before SEO validation.");

const htmlFiles = walkHtmlFiles(distRoot);

assert(htmlFiles.length > 0, "No generated HTML pages found.");

for (const htmlFile of htmlFiles) {
  validateHtmlPage(htmlFile);
}

const robotsPath = path.join(distRoot, "robots.txt");
const sitemapPath = path.join(distRoot, "sitemap-index.xml");

assert(existsSync(robotsPath), "robots.txt was not generated.");

if (SITE_BUILD.isPreview) {
  assert(!existsSync(sitemapPath), "Preview must not publish a sitemap.");
  assert(
    readFileSync(robotsPath, "utf-8").trim() === "User-agent: *\nDisallow: /",
    "Preview robots must block indexing.",
  );
} else {
  assert(existsSync(sitemapPath), "sitemap-index.xml was not generated.");
  assert(
    readFileSync(robotsPath, "utf-8").includes(`${SITE_URL_PREFIX}sitemap-index.xml`),
    "robots.txt does not point to the generated sitemap.",
  );
}

validateManifest();

validateCatalogCoverage();

validatePiInstallations();

validateLoopLatchBacklinks(htmlFiles);

const sitemapUrls = SITE_BUILD.isPreview ? [] : collectSitemapPageUrls(sitemapPath);

validateSitemapCoverage(htmlFiles, sitemapUrls);

validateLlmsTxt();

console.log(`SEO validated for ${htmlFiles.length} HTML page(s).`);
