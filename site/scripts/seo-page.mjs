import { assert, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached, getMetaContent, getLinkHref, getJsonLdBlocks } from "./seo-html.mjs";
import { validateLocalReferences } from "./seo-references.mjs";
import { validatePageMeta } from "./seo-page-meta.mjs";
import { validatePageGraph } from "./seo-page-graph.mjs";

const titleOwners = new Map();

const validateRenderedMarkdown = function validateRenderedMarkdown(html, relativePath) {
  const markdownMatch = html.match(
    /<div class="markdown">(?<content>[\s\S]*?)<\/div>\s*<\/article>/u,
  );

  if (!markdownMatch) {
    return;
  }

  assert(
    !/(?:<script|javascript:|\son[a-z]+\s*=)/iu.test(markdownMatch[1]),
    `${relativePath}: unsafe markup leaked into rendered Markdown`,
  );
  assert(
    !/<h1\b/iu.test(markdownMatch[1]),
    `${relativePath}: rendered Markdown must not include h1`,
  );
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
  validatePageGraph(jsonLdBlocks, relativePath);
  validateRenderedMarkdown(html, relativePath);
  validateLocalReferences(filePath, html, linkTags, metaTags);
};
