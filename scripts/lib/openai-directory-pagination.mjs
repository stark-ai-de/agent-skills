import { asString } from "./openai-directory-skill-records.mjs";

export const scanCategoryPages = async function scanCategoryPages(
  context,
  pageToken,
  pagesScanned = 1,
) {
  const page = await context.loadPage(pageToken);

  if (!Array.isArray(page?.plugins)) {
    throw new TypeError("[DIR-002] ChatGPT category catalog page is missing plugins[]");
  }

  const match = page.plugins.find((entry) => asString(entry?.id) === context.pluginId);

  if (match || pagesScanned >= context.maxPages) {
    return { match, pagesScanned };
  }

  const next = asString(page.pagination?.next_page_token);

  if (!next) {
    return { match, pagesScanned };
  }

  return scanCategoryPages(context, next, pagesScanned + 1);
};
