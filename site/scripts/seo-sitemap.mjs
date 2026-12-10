import { readFileSync } from "node:fs";
import path from "node:path";
import { assert, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, readCached, getMetaContent, getLinkHref } from "./seo-html.mjs";
import { filePathForSiteUrl } from "./seo-references.mjs";

const sitemapLocations = function sitemapLocations(xml) {
  return Array.from(xml.matchAll(/<loc>(?<url>[^<]+)<\/loc>/gu), (match) => match[1]);
};

export const collectSitemapPageUrls = function collectSitemapPageUrls(sitemapPath) {
  const sitemapIndex = readFileSync(sitemapPath, "utf-8");
  const childSitemaps = sitemapLocations(sitemapIndex);
  const pageUrls = [];

  assert(childSitemaps.length > 0, "sitemap-index.xml does not list any sitemap files.");

  for (const sitemapUrl of childSitemaps) {
    const sitemapFilePath = filePathForSiteUrl(new URL(sitemapUrl));
    assert(sitemapFilePath, `sitemap-index.xml: missing generated sitemap ${sitemapUrl}`);

    const sitemap = readFileSync(sitemapFilePath, "utf-8");
    const urls = sitemapLocations(sitemap);
    assert(urls.length > 0, `${normalizeRelativePath(sitemapFilePath)} does not list any URLs.`);

    for (const pageUrl of urls) {
      assert(!pageUrl.includes("/incubator/"), `sitemap includes incubator URL ${pageUrl}`);
      assert(!/\/404(?:\.html)?(?:$|[?#])/u.test(pageUrl), `sitemap includes 404 URL ${pageUrl}`);
      const pageFilePath = filePathForSiteUrl(new URL(pageUrl));
      assert(pageFilePath, `${normalizeRelativePath(sitemapFilePath)}: missing page ${pageUrl}`);
      assert(
        path.basename(pageFilePath) === "index.html",
        `${normalizeRelativePath(sitemapFilePath)}: sitemap URL is not an HTML page ${pageUrl}`,
      );
      pageUrls.push(pageUrl);
    }
  }

  return pageUrls;
};

export const validateSitemapCoverage = function validateSitemapCoverage(htmlFiles, sitemapUrls) {
  const listed = new Set(sitemapUrls);

  for (const htmlFile of htmlFiles) {
    const html = readCached(htmlFile);
    const relativePath = normalizeRelativePath(htmlFile);
    const robots = getMetaContent(getTags(html, "meta"), "name", "robots");
    const canonicalUrl = getLinkHref(getTags(html, "link"), "canonical");

    if (robots === "index, follow") {
      assert(
        listed.has(canonicalUrl),
        `${relativePath}: indexable canonical missing from sitemap: ${canonicalUrl}`,
      );
    } else {
      assert(
        !listed.has(canonicalUrl),
        `${relativePath}: noindex canonical listed in sitemap: ${canonicalUrl}`,
      );
    }
  }
};
