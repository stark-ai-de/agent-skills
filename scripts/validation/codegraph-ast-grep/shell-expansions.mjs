import { shellWordEnd } from "./shell-word.mjs";

const quoteMarks = new Set(["'", '"']);
const redirectionMarks = new Set(["<", ">"]);

const parenthesizedBody = (text, open) => {
  let depth = 1;

  for (let index = open + 1; index < text.length; index += 1) {
    const character = text[index];

    if (quoteMarks.has(character)) {
      index = shellWordEnd(text, index + 1, character);

      continue;
    }

    if (character === "\\") {
      index += 1;

      continue;
    }

    depth += Number(character === "(") - Number(character === ")");

    if (depth === 0) {
      return { body: text.slice(open + 1, index), end: index };
    }
  }

  return null;
};

const readsParentheses = (text, index, inDoubleQuotes) => {
  const character = text[index];

  if (text[index + 1] !== "(") {
    return false;
  }

  if (character === "$") {
    return text[index + 2] !== "(";
  }

  return !inDoubleQuotes && redirectionMarks.has(character);
};

const readSubstitution = (text, index, inDoubleQuotes) => {
  if (text[index] === "`") {
    const end = text.indexOf("`", index + 1);

    return end === -1 ? null : { body: text.slice(index + 1, end), end };
  }

  return readsParentheses(text, index, inDoubleQuotes) ? parenthesizedBody(text, index + 1) : null;
};

export const executableSubstitutionBodies = (text) => {
  const bodies = [];
  let inDoubleQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === "\\") {
      index += 1;

      continue;
    }

    if (character === '"') {
      inDoubleQuotes = !inDoubleQuotes;

      continue;
    }

    if (character === "'" && !inDoubleQuotes) {
      index = shellWordEnd(text, index + 1, character);

      continue;
    }

    const substitution = readSubstitution(text, index, inDoubleQuotes);

    if (substitution) {
      bodies.push(substitution.body);
      index = substitution.end;
    }
  }

  return bodies;
};

export const substitutionIsUnescaped = (text, index) => {
  let backslashes = 0;

  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }

  return backslashes % 2 === 0;
};
