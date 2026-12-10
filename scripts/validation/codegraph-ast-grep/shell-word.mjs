const quoteMarks = new Set(["'", '"']);
const whitespace = /\s/u;

const skipWhitespace = (text, start) => {
  let index = start;

  while (whitespace.test(text[index] ?? "")) {
    index += 1;
  }

  return index;
};

export const shellWordEnd = (text, start, quote) => {
  let index = start;

  while (index < text.length) {
    const character = text[index];

    if (quote ? character === quote : whitespace.test(character)) {
      break;
    }

    index += character === "\\" && quote !== "'" ? 2 : 1;
  }

  return Math.min(index, text.length);
};

export const readShellWord = (text, start) => {
  const opening = skipWhitespace(text, start);
  const quote = quoteMarks.has(text[opening]) ? text[opening] : null;
  const contentStart = quote ? opening + 1 : opening;
  const end = shellWordEnd(text, contentStart, quote);

  return { quote, content: text.slice(contentStart, end) };
};

export const shellCArgument = (commandText) => {
  const matches = [...commandText.matchAll(/(?:^|\s)-[A-Za-z]*c[A-Za-z]*(?=\s|$)/gu)];
  const match = matches.at(-1);

  if (!match) {
    return null;
  }

  const start = skipWhitespace(commandText, match.index + match[0].length);
  const argumentStart = commandText.startsWith("--", start) ? start + 2 : start;

  return readShellWord(commandText, argumentStart);
};
