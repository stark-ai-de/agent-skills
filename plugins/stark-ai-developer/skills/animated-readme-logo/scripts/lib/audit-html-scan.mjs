import { auditFailure } from "./audit-errors.mjs";
import { isObviouslyHiddenTag } from "./audit-html-attributes.mjs";
import { MAX_MARKDOWN_IMAGE_SYNTAX_BYTES } from "./audit-markdown-inline.mjs";
import { indexInRanges } from "./audit-ranges.mjs";

const HTML_VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const tagEnd = function tagEnd(markup, start, limit) {
  for (let index = start + 1; index < limit; index += 1) {
    const character = markup[index];

    if (['"', "'"].includes(character)) {
      const closingQuote = markup.indexOf(character, index + 1);

      if (closingQuote === -1 || closingQuote >= limit) {
        return -1;
      }

      index = closingQuote;
      continue;
    }

    if (character === ">") {
      return index;
    }
  }

  return -1;
};

const readTag = function readTag(markup, start, head, failOnUnclosed) {
  const limit = Math.min(markup.length, start + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);
  const end = tagEnd(markup, start, limit);

  if (end === -1 && failOnUnclosed) {
    throw auditFailure(
      `HTML <${head[2].toLowerCase()}> tag did not close within the ${MAX_MARKDOWN_IMAGE_SYNTAX_BYTES}-byte syntax limit`,
      "HTML_TAG_LIMIT",
    );
  }

  if (end === -1) {
    return { cursor: limit };
  }

  return {
    cursor: end + 1,
    tag: {
      name: head[2].toLowerCase(),
      closing: Boolean(head[1]),
      start,
      end: end + 1,
      markup: markup.slice(start, end + 1),
    },
  };
};

const nextTag = function nextTag(markup, cursor, { excludedRanges, headPattern, failOnUnclosed }) {
  const start = markup.indexOf("<", cursor);

  if (start === -1) {
    return null;
  }

  if (indexInRanges(start, excludedRanges)) {
    return { cursor: start + 1 };
  }

  if (markup.startsWith("<!--", start)) {
    const commentEnd = markup.indexOf("-->", start + 4);

    return { cursor: commentEnd === -1 ? markup.length : commentEnd + 3 };
  }

  headPattern.lastIndex = start;
  const head = headPattern.exec(markup);

  if (!head) {
    return { cursor: start + 1 };
  }

  return readTag(markup, start, head, failOnUnclosed);
};

export const scanHtmlTags = function scanHtmlTags(
  markup,
  excludedRanges = [],
  { failOnUnclosed = true } = {},
) {
  const tags = [];
  const headPattern = /<(?<closing>\/)?(?<tag>[A-Za-z][A-Za-z0-9:-]*)(?=[\s/>])/uy;
  const options = { excludedRanges, headPattern, failOnUnclosed };

  for (let cursor = 0; cursor < markup.length;) {
    const result = nextTag(markup, cursor, options);

    if (!result) {
      break;
    }

    if (result.tag) {
      tags.push(result.tag);
    }

    ({ cursor } = result);
  }

  return tags;
};

const closeAncestor = function closeAncestor(tag, stack, hiddenDepth) {
  const opening = stack.at(-1);

  if (opening?.name !== tag.name) {
    return hiddenDepth;
  }

  stack.pop();

  return hiddenDepth - Number(opening.hidden);
};

export const annotateHiddenAncestors = function annotateHiddenAncestors(tags) {
  const stack = [];
  let hiddenDepth = 0;

  for (const tag of tags) {
    if (tag.closing) {
      hiddenDepth = closeAncestor(tag, stack, hiddenDepth);

      continue;
    }

    tag.hiddenByAncestor = hiddenDepth > 0;
    const hidden = isObviouslyHiddenTag(tag.markup);

    if (!HTML_VOID_ELEMENTS.has(tag.name) && !/\/\s*>$/u.test(tag.markup)) {
      stack.push({ name: tag.name, hidden });

      hiddenDepth += Number(hidden);
    }
  }

  return tags;
};
