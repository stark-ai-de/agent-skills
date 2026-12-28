import { assert, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached, getMetaContent, getLinkHref, getJsonLdBlocks } from "./seo-html.mjs";
import { validateLocalReferences } from "./seo-references.mjs";
import { validatePageMeta } from "./seo-page-meta.mjs";
import { validatePageGraph } from "./seo-page-graph.mjs";

const titleOwners = new Map();
const descriptionOwners = new Map();

const validateRenderedMarkdown = function validateRenderedMarkdown(html, relativePath) {
  const regions = [
    ...html.matchAll(
      /<div\b[^>]*\bdata-markdown-region="(?<name>[^"]+)"[^>]*>(?<content>[\s\S]*?)<\/div>/gu,
    ),
  ];

  const declared = [...html.matchAll(/<[^>]+\bdata-markdown-region=/gu)];
  assert(
    regions.length === declared.length,
    `${relativePath}: every declared Markdown region must be validated`,
  );
  const ids = new Set();

  for (const [, name, content] of regions) {
    assert(!ids.has(name), `${relativePath}: duplicate Markdown region ${name}`);
    ids.add(name);

    for (const [tag] of content.matchAll(/<[^>]+>/gu)) {
      assert(
        !/^<(?:script|h1)\b|\son[a-z]+\s*=|(?:href|src)="javascript:/iu.test(tag),
        `${relativePath}/${name}: unsafe Markdown markup`,
      );
    }
  }

  if (/\/guide\/index\.html$|^(?:skills|incubator)\/[^/]+\/index\.html$/u.test(relativePath)) {
    assert(regions.length === 1, `${relativePath}: missing canonical Markdown region`);
  }
};

const validatePageIdentity = function validatePageIdentity({ title, relativePath, html }) {
  assert(title, `${relativePath}: missing <title>`);
  assert(title.length <= 65, `${relativePath}: title exceeds 65 characters`);
  assert(
    !titleOwners.has(title),
    `${relativePath}: duplicate title also used by ${titleOwners.get(title)}`,
  );
  titleOwners.set(title, relativePath);
  assert(
    (html.match(/<h1\b/giu) ?? []).length === 1,
    `${relativePath}: page must contain exactly one h1`,
  );

  const ids = [...html.matchAll(/<[a-z][^>]*\sid="(?<id>[^"]+)"/giu)].map((match) => match[1]);
  assert(ids.length === new Set(ids).size, `${relativePath}: duplicate document IDs`);

  const expectedLanguage = "en";
  assert(
    getTags(html, "html")[0]?.lang === expectedLanguage,
    `${relativePath}: invalid document locale`,
  );

  for (const image of getTags(html, "img")) {
    assert(Object.hasOwn(image, "alt"), `${relativePath}: image is missing alt text`);
  }
};

const validateProductObservation = (html, relativePath, families, metaTags) => {
  const identity = families
    .flatMap(({ identities }) => identities)
    .find(({ pluginId }) => relativePath === `plugins/${pluginId}/index.html`);

  if (!identity) {
    return;
  }

  const { pluginId, availability, displayName } = identity;
  assert(
    getMetaContent(metaTags, "property", "og:image:alt")?.startsWith(`${displayName},`),
    `${pluginId}: social card must use the listing name ${displayName}`,
  );

  if (availability.outcome === "unknown") {
    assert(html.includes("Listing status unavailable"), `${pluginId}: missing listing status`);

    return;
  }

  assert(html.includes(availability.label), `${pluginId}: missing dated listing observation`);
  assert(
    html.includes(
      availability.observedVersion
        ? `Observed listing version ${availability.observedVersion}.`
        : "No listing version was recorded.",
    ),
    `${pluginId}: listing evidence must not imply acceptance of the catalog source version`,
  );
};

export const validateHtmlPage = function validateHtmlPage(filePath, families) {
  const html = readCached(filePath);
  const relativePath = normalizeRelativePath(filePath);
  const metaTags = getTags(html, "meta");
  const linkTags = getTags(html, "link");
  const titleMatch = html.match(/<title>(?<title>[^<]+)<\/title>/iu);
  const description = getMetaContent(metaTags, "name", "description");
  const canonicalUrl = getLinkHref(linkTags, "canonical");
  const jsonLdBlocks = getJsonLdBlocks(html);
  const title = titleMatch?.[1]?.trim();

  validatePageIdentity({ title, relativePath, html });
  validatePageMeta({ description, canonicalUrl, linkTags, metaTags, relativePath });

  if (getMetaContent(metaTags, "name", "robots") === "index, follow") {
    assert(
      !descriptionOwners.has(description),
      `${relativePath}: description also used by ${descriptionOwners.get(description)}`,
    );
    descriptionOwners.set(description, relativePath);
  }

  validatePageGraph(jsonLdBlocks, relativePath, html);
  validateRenderedMarkdown(html, relativePath);
  validateProductObservation(html, relativePath, families, metaTags);
  validateLocalReferences(filePath, html, linkTags, metaTags);
};
