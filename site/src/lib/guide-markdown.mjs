import path from "node:path";
import { Marked } from "marked";
import { sanitizeMarkdownHtml } from "./sanitize-markdown.mjs";

const headingSlug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_ -]/gu, "")
    .trim()
    .replace(/ +/gu, "-") || "section";

const headingIds = (tokens) => {
  const ids = new Map();
  const claimed = new Set();

  for (const token of tokens.filter(({ type }) => type === "heading")) {
    const slug = headingSlug(token.text);
    let id = slug;
    let suffix = 0;

    while (claimed.has(id)) {
      suffix += 1;
      id = `${slug}-${suffix}`;
    }

    claimed.add(id);
    ids.set(token, id);
  }

  return ids;
};

const sectionTokens = (tokens, ids, sectionId) => {
  if (!sectionId) {
    return tokens.filter(({ type, depth }) => type !== "heading" || depth !== 1);
  }

  const start = tokens.findIndex((token) => ids.get(token) === sectionId);

  if (start === -1) {
    throw new Error(`Guide section does not exist: ${sectionId}`);
  }

  const end = tokens.findIndex(
    (token, index) =>
      index > start && token.type === "heading" && token.depth <= tokens[start].depth,
  );

  return tokens.slice(start, end === -1 ? undefined : end);
};

export const resolveGuideLink = (
  href,
  guidePath,
  { guideRoutes, siteRoute, repoLink, fragments },
) => {
  if (href.startsWith("#")) {
    return fragments.get(href.slice(1)) ?? `${siteRoute(guideRoutes[guidePath])}${href}`;
  }

  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/iu.test(href)) {
    return siteRoute(href);
  }

  const hash = href.indexOf("#");
  const target = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? "" : href.slice(hash);
  const relative = path.posix.normalize(path.posix.join(path.posix.dirname(guidePath), target));
  const route = guideRoutes[relative];

  if (relative === guidePath && fragments.has(fragment.slice(1))) {
    return fragments.get(fragment.slice(1));
  }

  return route ? `${siteRoute(route)}${fragment}` : `${repoLink(relative)}${fragment}`;
};

export const renderGuideMarkdown = (markdown, { guidePath, sectionId, idPrefix, ...links }) => {
  const parser = new Marked({ gfm: true });
  const tokens = parser.lexer(markdown);
  const ids = headingIds(tokens);
  const selected = sectionTokens(tokens, ids, sectionId);
  const fragments = new Map(
    selected
      .filter((token) => ids.has(token))
      .map((token) => {
        const id = ids.get(token);
        return [id, `#${idPrefix ? `${idPrefix}-` : ""}${id}`];
      }),
  );
  const firstHeading = selected.find(({ type }) => type === "heading");
  const offset = idPrefix && firstHeading ? 3 - firstHeading.depth : 0;

  parser.walkTokens(selected, (token) => {
    if (token.type === "link" || token.type === "image") {
      token.href = resolveGuideLink(token.href, guidePath, { ...links, fragments });
    }
  });

  parser.use({
    renderer: {
      heading(token) {
        const slug = ids.get(token) ?? headingSlug(token.text);
        const id = fragments.get(slug)?.slice(1);
        const depth = Math.min(6, Math.max(2, token.depth + offset));
        return `<h${depth}${id ? ` id="${id}"` : ""}>${this.parser.parseInline(token.tokens)}</h${depth}>`;
      },
      html() {
        return "";
      },
    },
  });

  return sanitizeMarkdownHtml(parser.parser(selected));
};
