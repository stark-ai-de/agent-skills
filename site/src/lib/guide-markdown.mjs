import path from "node:path";
import { Marked } from "marked";
/** @typedef {import("marked").Token} Token */
/** @typedef {import("marked").Tokens.Heading} Heading */
/** @typedef {{guidePath: string, sectionId?: string, idPrefix?: string, headings?: {id:string, text:string}[], guideRoutes: ReadonlyMap<string, string>, siteRoute: (href: string) => string, repoLink: (file: string) => string, assetLink: (file: string) => string}} GuideOptions */

import { sanitizeMarkdownHtml } from "./sanitize-markdown.mjs";

/** @param {string} text Markdown heading text. */
const headingSlug = (text) =>
  text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}_ -]/gu, "")
    .trim()
    .replaceAll(/ +/gu, "-") || "section";

/** @param {Token[]} tokens Lexed document. */
const headingIds = (tokens) => {
  /** @type {Map<Token, string>} */
  const ids = new Map();
  const claimed = new Set();

  for (const token of tokens.filter(isHeading)) {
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

/** @param {Token} token @returns {token is Heading} */
const isHeading = (token) => token.type === "heading";

/** @param {Token[]} tokens @param {Map<Token, string>} ids @param {string | undefined} sectionId */
const sectionTokens = (tokens, ids, sectionId) => {
  if (sectionId === undefined) {
    return tokens.filter((token) => !isHeading(token) || token.depth !== 1);
  }

  const start = tokens.findIndex((token) => ids.get(token) === sectionId);

  if (start === -1) {
    throw new Error(`Guide section does not exist: ${sectionId}`);
  }

  const section = tokens[start];

  if (!isHeading(section)) {
    throw new Error(`Expected heading for ${sectionId}`);
  }

  const end = tokens.findIndex(
    (token, index) => index > start && isHeading(token) && token.depth <= section.depth,
  );

  return tokens.slice(start, end === -1 ? undefined : end);
};

/** @param {string} href @param {string} guidePath @param {Pick<GuideOptions, "guideRoutes" | "siteRoute" | "repoLink"> & {fragments: Map<string, string>}} context */
const resolveGuideLink = (href, guidePath, { guideRoutes, siteRoute, repoLink, fragments }) => {
  const canonical = guideRoutes.get(guidePath);

  if (href.startsWith("#")) {
    const destination = canonical === undefined ? "" : siteRoute(canonical);

    return fragments.get(href.slice(1)) ?? `${destination}${href}`;
  }

  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/iu.test(href)) {
    return siteRoute(href);
  }

  return relativeGuideLink(href, guidePath, { guideRoutes, siteRoute, repoLink, fragments });
};

/** @param {string} href Destination. @param {string} guidePath Markdown source. @param {Pick<GuideOptions, "guideRoutes" | "siteRoute" | "repoLink"> & {fragments: Map<string, string>}} context Link context. */
const relativeGuideLink = (href, guidePath, { guideRoutes, siteRoute, repoLink, fragments }) => {
  const [target, anchor = ""] = href.split("#", 2);
  const fragment = anchor === "" ? "" : `#${anchor}`;
  const relative = path.posix.normalize(path.posix.join(path.posix.dirname(guidePath), target));
  const route = guideRoutes.get(relative);

  const destination = route === undefined ? repoLink(relative) : siteRoute(route);

  return relative === guidePath
    ? (fragments.get(anchor) ?? `${destination}${fragment}`)
    : `${destination}${fragment}`;
};

/** @param {Token} token @returns {token is import("marked").Tokens.Link | import("marked").Tokens.Image} */
const isLinkToken = (token) => token.type === "link" || token.type === "image";

/** @param {string} markdown @param {GuideOptions} options */
export const renderGuideMarkdown = (
  markdown,
  { guidePath, sectionId, idPrefix, headings, ...links },
) => {
  const parser = new Marked({ gfm: true });
  const tokens = parser.lexer(markdown);
  const ids = headingIds(tokens);
  const selected = sectionTokens(tokens, ids, sectionId);

  for (const [token, id] of ids) {
    if (isHeading(token) && (token.depth === 2 || token.depth === 3)) {
      headings?.push({ id, text: token.text.replaceAll("`", "") });
    }
  }

  const fragments = new Map(
    selected.flatMap((token) => {
      const id = ids.get(token);

      return id === undefined
        ? []
        : [[id, `#${idPrefix === undefined ? "" : `${idPrefix}-`}${id}`]];
    }),
  );

  const firstHeading = selected.find(isHeading);
  const offset = idPrefix !== undefined && firstHeading !== undefined ? 3 - firstHeading.depth : 0;

  void parser.walkTokens(selected, (token) => {
    if (isLinkToken(token)) {
      const repoLink = token.type === "image" ? links.assetLink : links.repoLink;

      token.href = resolveGuideLink(token.href, guidePath, { ...links, repoLink, fragments });
    }
  });

  parser.use({
    renderer: {
      heading(token) {
        const slug = ids.get(token) ?? headingSlug(token.text);
        const id = fragments.get(slug)?.slice(1);
        const depth = Math.min(6, Math.max(2, token.depth + offset));

        return `<h${depth}${id === undefined ? "" : ` id="${id}"`}>${this.parser.parseInline(token.tokens)}</h${depth}>`;
      },
      html() {
        return "";
      },
    },
  });

  return sanitizeMarkdownHtml(parser.parser(selected));
};
