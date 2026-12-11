import { readQuotedWord, shellTokenEscape } from "./quoted-text.mjs";

const quoteMarks = new Set(["'", '"']);
const punctuation = new Set([";", "{", "}", "(", ")"]);
const controlSeparators = new Set([";", "&", "&&", "||"]);

const readEscape = (text, index, current) => {
  if (!shellTokenEscape("\\", null, { current, next: text[index + 1] ?? "" })) {
    return { word: "\\", next: index + 1 };
  }

  return { word: text[index + 1] ?? "", next: index + 2 };
};

const ampersandIsLiteral = (current, following) => /[<>]$/u.test(current) || following === ">";

const tokenSeparator = (text, index, current) => {
  const character = text[index];
  const following = text[index + 1];

  if (/\s/u.test(character)) {
    return { token: "", next: index + 1 };
  }

  if (punctuation.has(character)) {
    return { token: character, next: index + 1 };
  }

  if ((character === "&" || character === "|") && following === character) {
    return { token: character.repeat(2), next: index + 2 };
  }

  if (character === "&" && !ampersandIsLiteral(current, following)) {
    return { token: character, next: index + 1 };
  }

  return null;
};

const appendToken = (tokens, token) => {
  if (token) {
    tokens.push(token);
  }
};

const readWordFragment = (text, index, current) => {
  const character = text[index];

  if (quoteMarks.has(character)) {
    return readQuotedWord(text, index, { escapePair: shellTokenEscape, allowUnclosed: true });
  }

  if (character === "\\") {
    return readEscape(text, index, current);
  }

  return { word: character, next: index + 1 };
};

export const shellTokens = (text) => {
  const tokens = [];
  let current = "";
  let index = 0;

  while (index < text.length) {
    const separator = tokenSeparator(text, index, current);

    if (separator) {
      appendToken(tokens, current);
      appendToken(tokens, separator.token);
      current = "";
      index = separator.next;
    } else {
      const fragment = readWordFragment(text, index, current);
      current += fragment.word;
      index = fragment.next;
    }
  }

  appendToken(tokens, current);

  return tokens;
};

export const shellCommandSegments = (text) => {
  const segments = [[]];

  for (const token of shellTokens(text)) {
    if (controlSeparators.has(token)) {
      segments.push([]);
    } else {
      segments.at(-1).push(token);
    }
  }

  return segments.filter((segment) => segment.length > 0);
};
