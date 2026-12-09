import { asString } from "./openai-directory-skill-records.mjs";

export const CHATGPT_CATEGORY_CATALOG_PREFIX =
  "https://chatgpt.com/backend-api/ps/plugin-categories/";

export const CATEGORY_CATALOG_PAGE_LIMIT = 50;

export const categorySlugFromName = function categorySlugFromName(category) {
  const slug = (asString(category) ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("&", " and ")
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");

  if (!slug) {
    throw new Error("[DIR-002] listing.plugin.category is missing");
  }

  return slug;
};

export const categoryCatalogUrl = function categoryCatalogUrl(slug, { pageToken, limit } = {}) {
  if (!asString(slug)) {
    throw new Error("[DIR-002] ChatGPT category slug is missing");
  }

  const url = new URL(`${CHATGPT_CATEGORY_CATALOG_PREFIX}${encodeURIComponent(slug)}/plugins`);
  url.searchParams.set("scope", "GLOBAL");
  url.searchParams.set("limit", String(limit ?? CATEGORY_CATALOG_PAGE_LIMIT));

  if (pageToken) {
    url.searchParams.set("pageToken", pageToken);
  }

  return url.toString();
};

export const publicCategoryCatalogUrl = function publicCategoryCatalogUrl(slug) {
  return categoryCatalogUrl(slug);
};
