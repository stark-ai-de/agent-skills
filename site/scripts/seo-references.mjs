import { existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  SITE_ORIGIN,
  SITE_BASE_PATH,
  PRODUCTION_BASE_PATH,
  SITE_BUILD,
} from "../src/lib/site-build.mjs";
import { assert, distRoot, normalizeRelativePath } from "./seo-validation-context.mjs";
import { getTags, getMetaContent, readCached } from "./seo-html.mjs";

const pageRelativeUrl = function pageRelativeUrl(value, fromFilePath) {
  const fromRelative = normalizeRelativePath(fromFilePath);
  const fromDirectory = path.posix.dirname(fromRelative);
  const basePath = `${SITE_BASE_PATH}/${fromDirectory === "." ? "" : `${fromDirectory}/`}`;

  return new URL(value, `${SITE_ORIGIN}${basePath}`);
};

const externalDestination = (url) => {
  if (url.origin !== SITE_ORIGIN) {
    return true;
  }

  if (url.pathname.startsWith(`${SITE_BASE_PATH}/`) || url.pathname === SITE_BASE_PATH) {
    return false;
  }

  if (SITE_BUILD.isPreview && url.pathname.startsWith(`${PRODUCTION_BASE_PATH}/`)) {
    const relative = url.pathname.slice(PRODUCTION_BASE_PATH.length + 1);

    return Boolean(path.extname(relative)) && !existsSync(path.join(distRoot, relative));
  }

  return !url.pathname.startsWith("/agent-skills-preview/");
};

const absoluteSiteReference = function absoluteSiteReference(value, fromFilePath) {
  const url = new URL(value);

  if (externalDestination(url)) {
    return;
  }

  assert(
    url.pathname === SITE_BASE_PATH || url.pathname.startsWith(`${SITE_BASE_PATH}/`),
    `${normalizeRelativePath(fromFilePath)}: internal URL is missing ${SITE_BASE_PATH} base path: ${value}`,
  );

  return url;
};

const resolveReference = function resolveReference(value, fromFilePath) {
  if (!value || value.startsWith("mailto:") || value.startsWith("tel:")) {
    return;
  }

  assert(
    !/^javascript:/iu.test(value),
    `${normalizeRelativePath(fromFilePath)}: unsafe URL ${value}`,
  );

  if (value.startsWith("#")) {
    return pageRelativeUrl(value, fromFilePath);
  }

  if (/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value)) {
    return absoluteSiteReference(value, fromFilePath);
  }

  if (value.startsWith("/")) {
    assert(
      value === SITE_BASE_PATH || value.startsWith(`${SITE_BASE_PATH}/`),
      `${normalizeRelativePath(fromFilePath)}: root URL is missing ${SITE_BASE_PATH} base path: ${value}`,
    );

    return new URL(value, SITE_ORIGIN);
  }

  return pageRelativeUrl(value, fromFilePath);
};

export const filePathForSiteUrl = function filePathForSiteUrl(url) {
  const pathname = decodeURIComponent(url.pathname);

  const withoutBase =
    pathname === SITE_BASE_PATH
      ? ""
      : pathname.replace(new RegExp(`^${SITE_BASE_PATH}/?`, "u"), "");

  const relativePath = withoutBase.replace(/^\/+/u, "");
  const directPath = path.join(distRoot, relativePath);

  if (existsSync(directPath) && statSync(directPath).isFile()) {
    return directPath;
  }

  const indexPath = path.join(directPath, "index.html");

  if (existsSync(indexPath)) {
    return indexPath;
  }
};

const assertHashTarget = function assertHashTarget(filePath, hash, context) {
  if (!hash || path.basename(filePath) !== "index.html") {
    return;
  }

  const target = decodeURIComponent(hash.slice(1));
  const html = readCached(filePath);
  const escapedTarget = target.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");

  assert(
    new RegExp(`\\s(?:id|name)="${escapedTarget}"(?:\\s|>)`, "u").test(html),
    `${context}: missing hash target #${target}`,
  );
};

export const validateSiteReference = function validateSiteReference(value, fromFilePath, context) {
  const url = resolveReference(value, fromFilePath);

  if (!url) {
    return;
  }

  const targetPath = filePathForSiteUrl(url);
  assert(targetPath, `${context}: missing generated target for ${value}`);
  assertHashTarget(targetPath, url.hash, context);
};

export const validateLocalReferences = function validateLocalReferences(
  filePath,
  html,
  linkTags,
  metaTags,
) {
  const relativePath = normalizeRelativePath(filePath);

  const linkedAttributes = [
    ...getTags(html, "a").map((attrs) => ["a", "href", attrs.href]),
    ...getTags(html, "img").map((attrs) => ["img", "src", attrs.src]),
    ...getTags(html, "script").map((attrs) => ["script", "src", attrs.src]),
    ...linkTags.map((attrs) => ["link", "href", attrs.href]),
  ];

  for (const [tagName, attributeName, value] of linkedAttributes) {
    if (value) {
      validateSiteReference(value, filePath, `${relativePath}: <${tagName}> ${attributeName}`);
    }
  }

  for (const imageMeta of ["og:image", "og:image:secure_url"]) {
    const imageUrl = getMetaContent(metaTags, "property", imageMeta);

    if (imageUrl) {
      validateSiteReference(imageUrl, filePath, `${relativePath}: ${imageMeta}`);
    }
  }

  const twitterImage = getMetaContent(metaTags, "name", "twitter:image");

  if (twitterImage) {
    validateSiteReference(twitterImage, filePath, `${relativePath}: twitter:image`);
  }
};
