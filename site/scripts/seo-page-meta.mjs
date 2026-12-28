import { readFileSync } from "node:fs";
import { SITE_ORIGIN, SITE_BASE_PATH, SITE_BUILD } from "../src/lib/site-build.mjs";
import { assert } from "./seo-validation-context.mjs";
import { getMetaContent, getLinkHref } from "./seo-html.mjs";
import { socialCardForPath, socialCardSize } from "../src/lib/social-cards.mjs";
import { filePathForSiteUrl } from "./seo-references.mjs";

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

const checkedCards = new Set();

const validateCardAsset = (image, relativePath) => {
  if (!checkedCards.has(image)) {
    const file = filePathForSiteUrl(new URL(image));
    assert(file, `${relativePath}: missing social card`);
    const png = readFileSync(file);
    assert(
      png.length > 24 &&
        png.toString("hex", 0, 8) === "89504e470d0a1a0a" &&
        png.readUInt32BE(16) === socialCardSize.width &&
        png.readUInt32BE(20) === socialCardSize.height,
      `${file}: invalid PNG or dimensions`,
    );
    checkedCards.add(image);
  }
};

const validateSocial = function validateSocial({
  metaTags,
  canonicalUrl,
  relativePath,
  description,
}) {
  const card = socialCardForPath(new URL(canonicalUrl).pathname);
  const image = new URL(card.path.slice(1), SITE_URL_PREFIX).href;
  const title = getMetaContent(metaTags, "property", "og:title");
  assert(title, `${relativePath}: missing og:title`);
  assert(
    title === getMetaContent(metaTags, "name", "twitter:title"),
    `${relativePath}: social titles differ`,
  );

  const openGraph = {
    "og:description": description,
    "og:url": canonicalUrl,
    "og:image": image,
    "og:image:secure_url": image,
    "og:image:type": "image/png",
    "og:image:width": String(socialCardSize.width),
    "og:image:height": String(socialCardSize.height),
    "og:image:alt": card.alt,
  };

  const x = {
    "twitter:card": "summary_large_image",
    "twitter:description": description,
    "twitter:image": image,
    "twitter:image:alt": card.alt,
  };

  for (const [attribute, values] of [
    ["property", openGraph],
    ["name", x],
  ]) {
    for (const [tag, value] of Object.entries(values)) {
      assert(getMetaContent(metaTags, attribute, tag) === value, `${relativePath}: invalid ${tag}`);
    }
  }

  validateCardAsset(image, relativePath);
};

export const validatePageMeta = function validatePageMeta(context) {
  validateLinks(context);
  validateRobots(context.metaTags, context.relativePath);
  const { relativePath, metaTags } = context;
  const locale = "en_US";
  assert(
    getMetaContent(metaTags, "property", "og:locale") === locale,
    `${relativePath}: invalid Open Graph locale`,
  );

  validateSocial(context);
};
