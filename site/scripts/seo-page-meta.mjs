import { SITE_ORIGIN, SITE_BASE_PATH, SITE_BUILD } from "../src/lib/site-build.mjs";
import { assert } from "./seo-validation-context.mjs";
import { getMetaContent, getLinkHref } from "./seo-html.mjs";

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;

const validateLinks = function validateLinks({
  description,
  canonicalUrl,
  linkTags,
  relativePath,
}) {
  assert(description, `${relativePath}: missing meta description`);
  assert(description.length <= 160, `${relativePath}: meta description exceeds 160 characters`);
  const expected = `${SITE_URL_PREFIX}${relativePath.replace(/index\.html$/u, "")}`;
  assert(canonicalUrl === expected, `${relativePath}: expected canonical URL ${expected}`);
  assert(
    linkTags.filter(({ rel }) => rel === "canonical").length === 1,
    `${relativePath}: expected one canonical link`,
  );
  assert(
    getLinkHref(linkTags, "icon") === `${SITE_BASE_PATH}/agent-skills-head.svg`,
    `${relativePath}: missing SVG favicon link`,
  );
  assert(
    getLinkHref(linkTags, "sitemap") ===
      (SITE_BUILD.isPreview ? undefined : `${SITE_URL_PREFIX}sitemap-index.xml`),
    `${relativePath}: invalid sitemap link for build target`,
  );
  assert(
    getLinkHref(linkTags, "manifest") === `${SITE_BASE_PATH}/site.webmanifest`,
    `${relativePath}: missing manifest link`,
  );
};

const validateRobots = function validateRobots(metaTags, relativePath) {
  const robots = getMetaContent(metaTags, "name", "robots");

  let expectedRobots = "index, follow";

  if (SITE_BUILD.isPreview || relativePath === "404.html") {
    expectedRobots = "noindex, nofollow";
  } else if (relativePath === "incubator/index.html" || relativePath.startsWith("incubator/")) {
    expectedRobots = "noindex, follow";
  }

  assert(robots === expectedRobots, `${relativePath}: expected robots ${expectedRobots}`);
  assert(
    getMetaContent(metaTags, "name", "googlebot"),
    `${relativePath}: missing googlebot metadata`,
  );
  assert(getMetaContent(metaTags, "name", "theme-color"), `${relativePath}: missing theme color`);
};

const validateSocial = function validateSocial({ metaTags, canonicalUrl, relativePath }) {
  assert(getMetaContent(metaTags, "property", "og:title"), `${relativePath}: missing og:title`);
  assert(
    getMetaContent(metaTags, "property", "og:description"),
    `${relativePath}: missing og:description`,
  );
  assert(
    getMetaContent(metaTags, "property", "og:url") === canonicalUrl,
    `${relativePath}: bad og:url`,
  );
  assert(
    getMetaContent(metaTags, "property", "og:image")?.startsWith(SITE_URL_PREFIX),
    `${relativePath}: missing og:image`,
  );
  assert(
    getMetaContent(metaTags, "property", "og:image:width"),
    `${relativePath}: missing og image width`,
  );
  assert(
    getMetaContent(metaTags, "property", "og:image:height"),
    `${relativePath}: missing og image height`,
  );
  assert(
    getMetaContent(metaTags, "property", "og:image:alt"),
    `${relativePath}: missing og image alt text`,
  );
  assert(
    getMetaContent(metaTags, "name", "twitter:card") === "summary_large_image",
    `${relativePath}: missing Twitter card`,
  );
  assert(
    getMetaContent(metaTags, "name", "twitter:title"),
    `${relativePath}: missing Twitter title`,
  );
  assert(
    getMetaContent(metaTags, "name", "twitter:description"),
    `${relativePath}: missing Twitter description`,
  );
  assert(
    getMetaContent(metaTags, "name", "twitter:image")?.startsWith(SITE_URL_PREFIX),
    `${relativePath}: missing Twitter image`,
  );
  assert(
    getMetaContent(metaTags, "name", "twitter:image:alt"),
    `${relativePath}: missing Twitter image alt text`,
  );
};

export const validatePageMeta = function validatePageMeta(context) {
  validateLinks(context);
  validateRobots(context.metaTags, context.relativePath);
  const { relativePath, metaTags } = context;
  const locale = relativePath === "plugins/stark-ai-focus/modi/index.html" ? "de_DE" : "en_US";
  assert(
    getMetaContent(metaTags, "property", "og:locale") === locale,
    `${relativePath}: invalid Open Graph locale`,
  );

  validateSocial(context);
};
