import { MAX_MARKDOWN_IMAGE_SYNTAX_BYTES } from "./audit-markdown-inline.mjs";

const unescapeMarkdownPunctuation = function unescapeMarkdownPunctuation(value) {
  return value.replaceAll(/\\(?<escaped>[!"#$%&'()*+,\-./:;<=>?@[\]^_`{|}~\\])/gu, "$<escaped>");
};

const quotedEnd = function quotedEnd(text, start, quote, limit) {
  for (let cursor = start + 1; cursor < limit; cursor += 1) {
    if (text[cursor] === "\\") {
      cursor += 1;
    } else if (text[cursor] === quote) {
      return cursor;
    }
  }

  return limit;
};

const closingParenthesis = function closingParenthesis(text, start, limit) {
  let depth = 1;

  for (let cursor = start; cursor < limit; cursor += 1) {
    const character = text[cursor];

    if (character === "\\") {
      cursor += 1;
      continue;
    }

    if (['"', "'"].includes(character)) {
      cursor = quotedEnd(text, cursor, character, limit);
      continue;
    }

    depth += Number(character === "(") - Number(character === ")");

    if (depth === 0) {
      return cursor;
    }
  }

  return -1;
};

const angleDestination = function angleDestination(text, start, limit) {
  let cursor = start + 1;

  while (cursor < limit) {
    if (text[cursor] === "\\" && cursor + 1 < limit) {
      cursor += 2;
      continue;
    }

    if (text[cursor] === ">") {
      break;
    }

    if (["\n", "\r"].includes(text[cursor])) {
      return null;
    }

    cursor += 1;
  }

  if (cursor >= limit || text[cursor] !== ">") {
    return null;
  }

  return { destination: text.slice(start + 1, cursor), afterDestination: cursor + 1 };
};

const bareDestination = function bareDestination(text, start, limit) {
  let cursor = start;
  let nested = 0;

  while (cursor < limit) {
    const character = text[cursor];

    if (character === "\\" && cursor + 1 < limit) {
      cursor += 2;
      continue;
    }

    if (character === ")" && nested === 0) {
      return { destination: text.slice(start, cursor), end: cursor + 1 };
    }

    if (/\s/u.test(character) && nested === 0) {
      break;
    }

    nested += Number(character === "(") - Number(character === ")");

    cursor += 1;
  }

  return { destination: text.slice(start, cursor), afterDestination: cursor };
};

const skipWhitespace = function skipWhitespace(text, start, limit) {
  let cursor = start;

  while (cursor < limit && /[ \t\n\r]/u.test(text[cursor])) {
    cursor += 1;
  }

  return cursor;
};

export const parseInlineImageDestination = function parseInlineImageDestination(text, openIndex) {
  const limit = Math.min(text.length, openIndex + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);
  const cursor = skipWhitespace(text, openIndex + 1, limit);

  if (cursor >= limit) {
    return null;
  }

  const parsed =
    text[cursor] === "<"
      ? angleDestination(text, cursor, limit)
      : bareDestination(text, cursor, limit);

  if (!parsed?.destination) {
    return null;
  }

  const end = parsed.end ?? closingParenthesis(text, parsed.afterDestination, limit) + 1;

  if (end === 0) {
    return null;
  }

  return { destination: unescapeMarkdownPunctuation(parsed.destination), end };
};
