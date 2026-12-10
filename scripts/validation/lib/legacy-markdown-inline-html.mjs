const inlineDelimiters = [
  ["<?", "?>"],
  ["<![CDATA[", "]]>"],
];

const targetDelimiters = [["<!--", "-->"], ...inlineDelimiters];

const findRawHtmlEnd = (value, start) => {
  let quote = null;

  for (let cursor = start; cursor < value.length; cursor += 1) {
    const character = value[cursor];

    if (quote) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return cursor + 1;
    }
  }

  return -1;
};

const regionEnd = (value, start, delimiters, unterminated) => {
  for (const [prefix, suffix] of delimiters) {
    if (value.startsWith(prefix, start)) {
      const close = value.indexOf(suffix, start + prefix.length);

      return close === -1 ? unterminated : close + suffix.length;
    }
  }

  return null;
};

const inlineRegionEnd = (value, start) => {
  const end = regionEnd(value, start, inlineDelimiters, -1);

  if (end !== null) {
    return end;
  }

  const tail = value.slice(start);

  if (/^<![A-Z]/u.test(tail)) {
    return findRawHtmlEnd(value, start + 2);
  }

  return /^<\/?[A-Za-z]/u.test(tail) ? findRawHtmlEnd(value, start + 1) : -1;
};

export const stripCommonMarkRawHtml = (value) => {
  let rendered = "";

  for (let cursor = 0; cursor < value.length;) {
    const end = value[cursor] === "<" ? inlineRegionEnd(value, cursor) : -1;

    if (end === -1) {
      rendered += value[cursor];
      cursor += 1;
    } else {
      cursor = end;
    }
  }

  return rendered;
};

const finishHtmlRegion = (value, start) => {
  const end = findRawHtmlEnd(value, start);

  return end === -1 ? value.length : end;
};

const targetTagEnd = (value, lower, start, tail) => {
  if (/^<\/[A-Za-z][A-Za-z0-9-]*\b/u.test(tail)) {
    return findRawHtmlEnd(value, start + 2);
  }

  const opening = /^<(?<tag>[A-Za-z][A-Za-z0-9-]*)\b/u.exec(tail);

  if (!opening) {
    return -1;
  }

  const openingEnd = findRawHtmlEnd(value, start + 1);

  if (openingEnd === -1) {
    return -1;
  }

  const { tag } = opening.groups;
  const closeStart = lower.indexOf(`</${tag.toLowerCase()}`, openingEnd);

  return closeStart === -1 ? openingEnd : finishHtmlRegion(value, closeStart + 2);
};

const targetRegionEnd = (value, lower, start) => {
  const end = regionEnd(value, start, targetDelimiters, value.length);

  if (end !== null) {
    return end;
  }

  const tail = value.slice(start);

  if (/^<![A-Z]/u.test(tail)) {
    return finishHtmlRegion(value, start + 2);
  }

  return targetTagEnd(value, lower, start, tail);
};

export const stripTargetRawHtmlRegions = (value, excludedBoundary) => {
  const lower = value.toLowerCase();
  let visible = "";

  for (let cursor = 0; cursor < value.length;) {
    const start = value.indexOf("<", cursor);

    if (start === -1) {
      return visible + value.slice(cursor);
    }

    visible += value.slice(cursor, start);

    const end = targetRegionEnd(value, lower, start);

    if (end === -1) {
      visible += value[start];
      cursor = start + 1;
    } else {
      visible += excludedBoundary;
      cursor = end;
    }
  }

  return visible;
};
