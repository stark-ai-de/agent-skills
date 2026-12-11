import { assert, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached, getMetaContent, getLinkHref, getJsonLdBlocks } from "./seo-html.mjs";
import { validateLocalReferences } from "./seo-references.mjs";
import { validatePageMeta } from "./seo-page-meta.mjs";
import { validatePageGraph } from "./seo-page-graph.mjs";

const titleOwners = new Map();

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

  const expectedLanguage = relativePath === "plugins/stark-ai-focus/modi/index.html" ? "de" : "en";
  assert(
    getTags(html, "html")[0]?.lang === expectedLanguage,
    `${relativePath}: invalid document locale`,
  );

  for (const image of getTags(html, "img")) {
    assert(Object.hasOwn(image, "alt"), `${relativePath}: image is missing alt text`);
  }
};

export const validateHtmlPage = function validateHtmlPage(filePath) {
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
  validatePageGraph(jsonLdBlocks, relativePath, html);
  validateRenderedMarkdown(html, relativePath);
  validateLocalReferences(filePath, html, linkTags, metaTags);
};
