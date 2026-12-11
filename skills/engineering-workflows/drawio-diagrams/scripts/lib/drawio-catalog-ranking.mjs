import { itemTags, itemTitle, resultFor } from "./drawio-catalog-fields.mjs";
import { phoneticToken } from "./drawio-search-tokens.mjs";

const tagTokens = function tagTokens(item) {
  return [
    ...new Set(
      itemTags(item)
        .toLowerCase()
        .replaceAll(/[/,()]/gu, " ")
        .split(/\s+/u)
        .filter((token) => token.length >= 2),
    ),
  ];
};

const termScore = function termScore(term, tags) {
  if (tags.includes(term)) {
    return 1;
  }

  const phonetic = phoneticToken(term);

  return phonetic && tags.some((tag) => phoneticToken(tag) === phonetic) ? 0.5 : 0;
};

const rankItem = function rankItem(item, terms, index) {
  const title = itemTitle(item);
  const tags = tagTokens(item);
  const scores = terms.map((term) => termScore(term, tags));

  const titleTokens = new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .filter(Boolean),
  );

  return {
    item,
    index,
    matchedTerms: scores.filter((score) => score > 0).length,
    score: scores.reduce((sum, score) => sum + score, 0),
    titleHits: terms.filter((term) => titleTokens.has(term)).length,
  };
};

export const searchCatalog = function searchCatalog(data, terms, args) {
  const ranked = data
    .filter((item) => !args.type || item.type === args.type)
    .map((item, index) => rankItem(item, terms, index))
    .filter((entry) => entry.matchedTerms > 0);

  const strict = ranked.filter((entry) => entry.matchedTerms === terms.length);
  const pool = strict.length > 0 ? strict : ranked;
  const fallback = strict.length === 0 && pool.length > 0;

  const matches = pool
    .toSorted(
      (a, b) =>
        b.score - a.score ||
        b.titleHits - a.titleHits ||
        itemTitle(a.item).localeCompare(itemTitle(b.item)) ||
        a.index - b.index,
    )
    .slice(0, args.limit)
    .map(({ item }) => resultFor(item));

  return { matches, fallback };
};
