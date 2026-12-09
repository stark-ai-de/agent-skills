import { chatgptPluginIdFromUrl } from "./openai-directory-urls.mjs";
import {
  DIRECTORY_FETCH_TIMEOUT_MS,
  DIRECTORY_USER_AGENT,
  CATEGORY_CATALOG_MAX_PAGES,
} from "./openai-directory-policy.mjs";
import { asString } from "./openai-directory-skill-records.mjs";
import { scanCategoryPages } from "./openai-directory-pagination.mjs";
import { fetchJsonDocument } from "./openai-directory-fetch.mjs";
import {
  categoryCatalogUrl,
  categorySlugFromName,
  publicCategoryCatalogUrl,
} from "./openai-category-catalog-url.mjs";
import {
  catalogCardFromEntry,
  compareCategoryCatalog,
  sanitizeCatalogCard,
} from "./openai-category-catalog-card.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";

export const fetchCategoryCatalogPage = async function fetchCategoryCatalogPage(
  url,
  { fetchImpl = fetch, timeoutMs } = {},
) {
  return fetchJsonDocument(url, {
    fetchImpl,
    timeoutMs: timeoutMs ?? DIRECTORY_FETCH_TIMEOUT_MS,
    userAgent: DIRECTORY_USER_AGENT,
    requirement: "DIR-002",
    label: "ChatGPT category catalog",
  });
};

export const verifyListingAgainstCategoryCatalog =
  async function verifyListingAgainstCategoryCatalog({ root, fetchImpl = fetch, timeoutMs } = {}) {
    const listing = readOpenAiListing(root);
    const pluginId = chatgptPluginIdFromUrl(listing.plugin?.urls?.chatgptPlugin);
    const displayName = asString(listing.plugin?.displayName);
    const categorySlug = categorySlugFromName(listing.plugin?.category);
    const catalogUrl = publicCategoryCatalogUrl(categorySlug);

    const { match, pagesScanned } = await scanCategoryPages({
      pluginId,
      maxPages: CATEGORY_CATALOG_MAX_PAGES,
      loadPage: (pageToken) =>
        fetchCategoryCatalogPage(categoryCatalogUrl(categorySlug, { pageToken }), {
          fetchImpl,
          timeoutMs,
        }),
    });

    const catalogCard = match ? catalogCardFromEntry(match) : undefined;

    const errors = compareCategoryCatalog({
      expectedPluginId: pluginId,
      expectedDisplayName: displayName,
      catalogCard,
      categorySlug,
      pagesScanned,
    });

    return {
      pluginId,
      catalogUrl,
      categorySlug,
      pagesScanned,
      catalog: sanitizeCatalogCard(catalogCard),
      errors,
    };
  };
