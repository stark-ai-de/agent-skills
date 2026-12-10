import { shellEscapePair } from "./shell-token-positions.mjs";

const quoteMarks = new Set(["'", '"']);
const redirectionSuffixes = new Set(["<", ">"]);

const skipQuoted = (text, start) => {
  const quote = text[start];
  let index = start + 1;

  while (index < text.length) {
    const character = text[index];

    if (character === quote) {
      return index + 1;
    }

    index += shellEscapePair(character, quote) ? 2 : 1;
  }

  return text.length;
};

const nextUnquoted = (text, index) => {
  const character = text[index];

  if (quoteMarks.has(character)) {
    return skipQuoted(text, index);
  }

  return shellEscapePair(character, null) ? index + 2 : index;
};

const splitAtDelimiters = (text, delimiterWidth, respectQuotes) => {
  const parts = [];
  let start = 0;
  let index = 0;

  while (index < text.length) {
    const next = respectQuotes ? nextUnquoted(text, index) : index;

    if (next !== index) {
      index = next;

      continue;
    }

    const width = delimiterWidth(text, index, start);

    if (width > 0) {
      parts.push(text.slice(start, index));
      start = index + width;
    }

    index += Math.abs(width) || 1;
  }

  parts.push(text.slice(start));

  return parts;
};

const pipelineDelimiter = (text, index) => {
  if (text[index] === "|") {
    return text[index + 1] === "|" ? -2 : 1;
  }

  return 0;
};

const controlDelimiter = (text, index, start) => {
  const character = text[index];
  const pair = text.slice(index, index + 2);

  if (pair === "&&" || pair === "||") {
    return 2;
  }

  const followsRedirection = index > start && redirectionSuffixes.has(text[index - 1]);

  return character === ";" || (character === "&" && !followsRedirection) ? 1 : 0;
};

export const splitPipeline = (text, respectQuotes) =>
  splitAtDelimiters(text, pipelineDelimiter, respectQuotes);

export const splitShellControlCommands = (text) =>
  splitAtDelimiters(text, controlDelimiter, true).filter((part) => part.trim());
