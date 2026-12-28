import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { SITE_BASE_PATH, SITE_BUILD, SITE_ORIGIN } from "../src/lib/site-build.mjs";
import { markdownPath } from "../src/lib/discovery-routes.mjs";
import { assert, distRoot, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, getMetaContent, readCached } from "./seo-html.mjs";
import { validateSiteReference } from "./seo-references.mjs";

const prefix = `${SITE_ORIGIN}${SITE_BASE_PATH}`;
const llmsPath = path.join(distRoot, "llms.txt");
const catalogPath = path.join(distRoot, "agent-catalog.json");
const markdownRoot = path.join(distRoot, "markdown");

const validateInstallRoutes = (entries) => {
  for (const { id, name, summary, url, installations } of entries) {
    assert(id && name && summary && installations.length, `Incomplete catalog entry ${id}`);

    for (const route of installations) {
      assert(route.host && route.url.startsWith(`${prefix}/`), `Invalid install route for ${id}`);
      validateSiteReference(route.url, catalogPath, url);
    }
  }
};

const validateCatalog = function validateCatalog(canonicalRoutes) {
  const entries = JSON.parse(readCached(catalogPath));

  const eligible = [...canonicalRoutes].filter((route) =>
    /^\/(?:plugins|skills)\/[^/]+\/$/u.test(route),
  );

  const urls = new Set(entries.map(({ url }) => url));
  const ids = new Set(entries.map(({ id }) => id));

  assert(
    entries.length === urls.size && entries.length === ids.size,
    "Duplicate agent catalog entry",
  );

  assert(
    entries.length === eligible.length && eligible.every((route) => urls.has(`${prefix}${route}`)),
    "Agent catalog must cover exactly the public plugin and skill pages",
  );

  validateInstallRoutes(entries);
};

const validateDiscoveryLinks = (file) => {
  const relative = normalizeRelativePath(file);
  marked.walkTokens(marked.lexer(readCached(file)), (token) => {
    if (token.type !== "link" && token.type !== "image") {
      return;
    }

    const url = new URL(token.href, `${prefix}/${relative}`);
    assert(
      !url.href.startsWith(`${prefix}/incubator/`),
      `${relative}: discovery links must exclude incubator pages`,
    );
    validateSiteReference(token.href, file, relative);
  });
};

const validateMarkdown = (route, { alternate, relative, expectedMarkdown }) => {
  const markdown = markdownPath(route);

  if (!markdown) {
    assert(!alternate.length, `${relative}: unexpected Markdown alternate`);

    return;
  }

  assert(
    alternate.length === 1 && alternate[0].href === `${SITE_BASE_PATH}${markdown}`,
    `${relative}: invalid Markdown alternate`,
  );

  const markdownFile = path.join(distRoot, markdown);
  const body = readCached(markdownFile);

  assert(
    body.startsWith("# ") && body.includes(`[Catalog page](${prefix}${route})`),
    `${relative}: Markdown must identify its canonical page`,
  );
  expectedMarkdown.add(markdownFile);
};

const validatePageDiscovery = function validatePageDiscovery(
  file,
  canonicalRoutes,
  expectedMarkdown,
) {
  const html = readCached(file);
  const links = getTags(html, "link");
  const description = links.filter(({ rel }) => rel === "describedby");

  const alternate = links.filter(
    ({ rel, type }) => rel === "alternate" && type === "text/markdown",
  );

  const catalog = getTags(html, "div").find((tag) => tag["data-webmcp-catalog"]);
  const relative = normalizeRelativePath(file);
  const indexable = getMetaContent(getTags(html, "meta"), "name", "robots") === "index, follow";

  if (!indexable) {
    assert(
      !description.length && !alternate.length && !catalog,
      `${relative}: discovery must be disabled`,
    );

    return;
  }

  const route = `/${relative.replace(/index\.html$/u, "")}`;
  canonicalRoutes.add(route);

  assert(
    description.length === 1 && description[0].href === `${SITE_BASE_PATH}/llms.txt`,
    `${relative}: missing llms.txt reference`,
  );

  assert(
    catalog?.["data-webmcp-catalog"] === `${SITE_BASE_PATH}/agent-catalog.json`,
    `${relative}: missing WebMCP catalog`,
  );

  validateMarkdown(route, { alternate, relative, expectedMarkdown });
};

export const validateDiscovery = function validateDiscovery(files) {
  const canonicalRoutes = new Set();
  const expectedMarkdown = new Set();

  for (const file of files) {
    validatePageDiscovery(file, canonicalRoutes, expectedMarkdown);
  }

  if (SITE_BUILD.isPreview) {
    for (const file of [llmsPath, catalogPath, markdownRoot]) {
      assert(!existsSync(file), `Preview must omit ${path.basename(file)}`);
    }

    return;
  }

  validateCatalog(canonicalRoutes);

  const generated = readdirSync(markdownRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

  const index = readCached(llmsPath);
  validateDiscoveryLinks(llmsPath);

  assert(
    generated.length === expectedMarkdown.size &&
      generated.every((file) => expectedMarkdown.has(file)),
    "Markdown files must match the public HTML alternates",
  );

  for (const file of generated) {
    validateDiscoveryLinks(file);
    assert(
      index.includes(`(${prefix}/${normalizeRelativePath(file)})`),
      `llms.txt is missing ${normalizeRelativePath(file)}`,
    );
  }
};
