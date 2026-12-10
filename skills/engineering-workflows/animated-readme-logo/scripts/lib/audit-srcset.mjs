const skipSeparators = (value, start) => {
  let index = start;

  while (index < value.length && /[\t\n\f\r ,]/u.test(value[index])) {
    index += 1;
  }

  return index;
};

const tokenEnd = (value, start) => {
  let index = start;

  while (index < value.length && !/[\t\n\f\r ]/u.test(value[index])) {
    index += 1;
  }

  return index;
};

const addNonemptyTokens = (urls, token) => {
  urls.push(...token.split(",").filter(Boolean));
};

const addTokens = (urls, token) => {
  const dataMarker = token.search(/(?:^|,)data:/iu);

  if (dataMarker === -1) {
    addNonemptyTokens(urls, token);

    return token.endsWith(",");
  }

  const dataStart = token[dataMarker] === "," ? dataMarker + 1 : dataMarker;

  addNonemptyTokens(urls, token.slice(0, dataMarker));
  urls.push(token.slice(dataStart));

  return false;
};

const skipDescriptors = (value, start) => {
  let index = start;
  let parentheses = 0;

  while (index < value.length) {
    const character = value[index];

    index += 1;

    if (character === "(") {
      parentheses += 1;
    } else if (character === ")" && parentheses > 0) {
      parentheses -= 1;
    } else if (character === "," && parentheses === 0) {
      break;
    }
  }

  return index;
};

export const srcsetUrls = (value) => {
  const urls = [];
  let index = 0;

  while (index < value.length) {
    const start = skipSeparators(value, index);

    if (start >= value.length) {
      break;
    }

    index = tokenEnd(value, start);

    if (!addTokens(urls, value.slice(start, index))) {
      index = skipDescriptors(value, index);
    }
  }

  return urls;
};

export const singleBareSrcsetUrl = (value) => {
  const literal = String(value || "").trim();
  const urls = srcsetUrls(literal);

  return urls.length === 1 && urls[0] === literal ? urls[0] : null;
};

export const isPositiveReducedMotionMedia = (value) => {
  const media = String(value || "").trim();
  const normalized = media.replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase());

  return /^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/u.test(normalized);
};
