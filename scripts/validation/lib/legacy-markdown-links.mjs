const findClosingBracket = (value, start) => {
  let depth = 1;

  for (let cursor = start; cursor < value.length; cursor += 1) {
    const character = value[cursor];

    if (character === "\\") {
      cursor += 1;
    } else if (character === "[") {
      depth += 1;
    } else if (character === "]") {
      depth -= 1;

      if (depth === 0) {
        return cursor;
      }
    }
  }

  return -1;
};

const advanceQuote = (quote, character) => {
  if (quote) {
    return character === quote ? null : quote;
  }

  return character === '"' || character === "'" ? character : null;
};

const findClosingParenthesis = (value, start) => {
  let depth = 1;
  let quote = null;

  for (let cursor = start; cursor < value.length; cursor += 1) {
    const character = value[cursor];

    if (character === "\\") {
      cursor += 1;
      continue;
    }

    const quoted = advanceQuote(quote, character);

    if (quote || quoted) {
      quote = quoted;
      continue;
    }

    depth += Number(character === "(") - Number(character === ")");

    if (depth === 0) {
      return cursor;
    }
  }

  return -1;
};

const inlineLinkEnd = (value, start) => {
  const close = findClosingParenthesis(value, start + 1);

  const valid =
    /^[ \t]*(?:<[^<>\n]*>|[^\s<>()]+)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?[ \t]*$/u;

  return close !== -1 && valid.test(value.slice(start + 1, close)) ? close + 1 : -1;
};

const linkEnd = (value, start, image) => {
  if (value[start] === "(") {
    return inlineLinkEnd(value, start);
  }

  if (!image) {
    return -1;
  }

  if (value[start] === "[") {
    const close = findClosingBracket(value, start + 1);

    if (close !== -1) {
      return close + 1;
    }
  }

  return start;
};

const linkAt = (value, cursor, excludedBoundary) => {
  const image = value.startsWith("![", cursor);

  if (!image && value[cursor] !== "[") {
    return null;
  }

  const labelStart = cursor + (image ? 2 : 1);
  const labelEnd = findClosingBracket(value, labelStart);

  if (labelEnd === -1) {
    return null;
  }

  const end = linkEnd(value, labelEnd + 1, image);

  if (end === -1) {
    return null;
  }

  return { end, text: image ? excludedBoundary : value.slice(labelStart, labelEnd) };
};

export const renderLinksAndRemoveImages = (value, { excludedBoundary = "" } = {}) => {
  let rendered = "";

  for (let cursor = 0; cursor < value.length;) {
    if (value[cursor] === "\\" && cursor + 1 < value.length) {
      rendered += value.slice(cursor, cursor + 2);
      cursor += 2;
      continue;
    }

    const link = linkAt(value, cursor, excludedBoundary);

    if (link) {
      rendered += link.text;
      cursor = link.end;
    } else {
      rendered += value[cursor];
      cursor += 1;
    }
  }

  return rendered;
};
