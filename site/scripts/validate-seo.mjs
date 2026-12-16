import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { SITE_ORIGIN, SITE_BASE_PATH, SITE_BUILD } from "../src/lib/site-build.mjs";
import { assert, distRoot, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached } from "./seo-html.mjs";
import { validateSiteReference } from "./seo-references.mjs";
import { collectSitemapPageUrls, validateSitemapCoverage } from "./seo-sitemap.mjs";
import { validateHtmlPage } from "./seo-page.mjs";

import { loadPluginCatalog } from "../../scripts/lib/plugin-catalog.mjs";
import { installHosts } from "../../scripts/lib/plugin-installation.mjs";
import { piSkillRoutes } from "../../scripts/lib/agent-memory.mjs";
import { githubRepositorySlug } from "../../scripts/lib/listing-identity.mjs";
import rootManifest from "../../package.json" with { type: "json" };

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;
const isString = new Ajv2020().compile({ type: "string" });
const LOOPLATCH_URL = "https://loop-latch-opal.vercel.app/";
const { dirname } = import.meta;
const siteRoot = path.resolve(dirname, "..");
const repoRoot = path.resolve(siteRoot, "..");

const families = loadPluginCatalog(repoRoot);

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

    const skills = walkSkillFiles(sourceDirectory);
    const directories = routeRoot === "skills" ? ["", routeRoot] : [routeRoot];

    for (const directory of directories) {
      const page = readCached(path.join(distRoot, directory, "index.html"));

      const names = getTags(page, "article")
        .map((row) => row["data-skill"])
        .filter(Boolean);

      assert(names.length === skills.length, `${directory}/: incorrect explorer size`);

      for (const file of skills) {
        const name = path.basename(path.dirname(file));

        assert(names.includes(name), `${directory}/: missing explorer entry ${name}`);
      }
    }

    for (const skillFile of skills) {
      const skillName = path.basename(path.dirname(skillFile));
      const generatedPage = path.join(distRoot, routeRoot, skillName, "index.html");
      assert(
        existsSync(generatedPage),
        `${sourceRoot}/${skillName}: missing generated catalog page ${routeRoot}/${skillName}/`,
      );
    }
  }
};

const buttons = (route) => getTags(readCached(path.join(distRoot, route, "index.html")), "button");

const validatePiInstallations = () => {
  const names = piSkillRoutes.map(({ skill }) => skill);
  const repository = githubRepositorySlug(rootManifest.repository);
  const expected = (skills) => `npx skills@1.5.23 add ${repository} --skill ${skills} -a pi --copy`;

  const checkCommands = (route, skills) => {
    const commands = buttons(route)
      .map((button) => button["data-copy-command"])
      .filter((command) => command?.includes("-a pi"));

    assert(commands.length === skills.length, `${route}/: incorrect number of Pi copy actions`);

    for (const skill of skills) {
      assert(commands.includes(expected(skill)), `${route}/: missing Pi copy action for ${skill}`);
    }
  };

  assert(names.length === 4 && new Set(names).size === 4, "Expected four distinct Pi skills");

  const piPage = readCached(path.join(distRoot, "install/pi/index.html"));

  const anchors = getTags(piPage, "section")
    .filter((section) => section.class?.split(/\s+/u).includes("install-route"))
    .map((section) => section.id);

  assert(
    anchors.length === names.length &&
      names.every((name) => anchors.filter((anchor) => anchor === name).length === 1),
    "install/pi/: each of the four Pi skill anchors must identify exactly one installation section",
  );

  for (const route of ["", "skills"]) {
    assert(
      buttons(route).some((item) => item["data-filter"] === "host" && item.value === "pi"),
      `${route}/: missing Pi host filter`,
    );
    const rows = getTags(readCached(path.join(distRoot, route, "index.html")), "article");
    const matches = rows.filter((row) => row["data-hosts"]?.split(" ").includes("pi"));
    assert(
      matches.length === names.length &&
        names.every((name) =>
          matches.some(
            (row) => row["data-skill"] === name && row["data-collection"] === "agent-memory",
          ),
        ),
      `${route}/: Pi filter must match the four Agent Memory skills`,
    );
    checkCommands(route, names);
  }

  checkCommands("install/pi", names);
  checkCommands("collections/agent-memory", [names.join(" ")]);

  for (const name of names) {
    checkCommands(`skills/${name}`, [name]);
  }
};

const validateRetiredLinks = function validateRetiredLinks(htmlFiles) {
  for (const htmlFile of htmlFiles) {
    const links = getTags(readCached(htmlFile), "a");

    assert(
      !links.some(({ href }) => href?.startsWith(LOOPLATCH_URL)),
      `${normalizeRelativePath(htmlFile)}: retired LoopLatch link`,
    );
  }
};

const validateLlmsTxt = function validateLlmsTxt() {
  const llmsPath = path.join(distRoot, "llms.txt");
  assert(existsSync(llmsPath), "llms.txt was not generated.");

  const content = readFileSync(llmsPath, "utf-8");
  assert(content.startsWith("# "), "llms.txt must start with an H1.");
  assert(!content.includes("/incubator/"), "llms.txt must not list incubator pages.");

  for (const { identities, family } of families) {
    for (const identity of identities) {
      const relative = `plugins/${identity.pluginId}/`;
      assert(
        content.includes(`${SITE_URL_PREFIX}${relative}`),
        `llms.txt missing ${identity.pluginId}`,
      );
      assert(
        existsSync(path.join(distRoot, relative, "index.html")),
        `Missing ${identity.pluginId} page`,
      );

      if (identity.listingUrl) {
        assert(
          content.includes(identity.listingUrl),
          `llms.txt missing ${identity.pluginId} listing URL`,
        );
      }
    }

    assert(
      existsSync(path.join(distRoot, "plugins", family, "guide/index.html")),
      `Missing ${family} canonical guide`,
    );
  }

  for (const host of Object.keys(installHosts)) {
    const relative = `install/${host}/`;
    assert(content.includes(`${SITE_URL_PREFIX}${relative}`), `llms.txt missing ${host}`);
    assert(existsSync(path.join(distRoot, relative, "index.html")), `Missing ${host} install page`);
  }

  for (const skillFile of walkSkillFiles(path.join(repoRoot, "skills"))) {
    const skillName = path.basename(path.dirname(skillFile));
    assert(
      content.includes(`${SITE_URL_PREFIX}skills/${skillName}/`),
      `llms.txt missing public skill ${skillName}`,
    );
  }
};

assert(existsSync(distRoot), "site/dist does not exist. Run astro build before SEO validation.");

const focusRedirect = "plugins/stark-ai-focus/modi/index.html";
const redirectHtml = readCached(path.join(distRoot, focusRedirect));
const target = `${SITE_BASE_PATH}/plugins/stark-ai-focus/#focus-auto`;

assert(
  getTags(redirectHtml, "meta").some(
    (tag) => tag["http-equiv"] === "refresh" && tag.content === `0;url=${target}`,
  ) && getTags(redirectHtml, "a").some((tag) => tag.href === target),
  "The former Focus modes page must redirect to Focus Auto.",
);

assert(
  readCached(path.join(distRoot, "plugins/stark-ai-focus/index.html")).includes('id="focus-auto"'),
  "Missing Focus Auto redirect target.",
);

const htmlFiles = walkHtmlFiles(distRoot).filter(
  (file) => normalizeRelativePath(file) !== focusRedirect,
);

assert(htmlFiles.length > 0, "No generated HTML pages found.");

for (const htmlFile of htmlFiles) {
  validateHtmlPage(htmlFile, families);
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

validateRetiredLinks(htmlFiles);

const sitemapUrls = SITE_BUILD.isPreview ? [] : collectSitemapPageUrls(sitemapPath);

assert(
  !sitemapUrls.some((url) => url.endsWith("/plugins/stark-ai-focus/modi/")),
  "The Focus redirect must stay out of the sitemap.",
);

validateSitemapCoverage(htmlFiles, sitemapUrls);

validateLlmsTxt();

console.log(`SEO validated for ${htmlFiles.length} HTML page(s).`);
