export const findHeredocEnd = (lines, lineIndex, { delimiter, stripTabs }) =>
  lines.findIndex((candidate, index) => {
    const bodyLine = stripTabs ? candidate.replace(/^\t+/u, "") : candidate;

    return index > lineIndex && bodyLine === delimiter;
  });

export const optionHasInlineValue = (token) => token.includes("=") || /^-[A-Za-z].+/u.test(token);

export const skipWrapperOptions = (tokens, start, optionsWithValues) => {
  let index = start;

  while (tokens[index]?.startsWith("-")) {
    const option = tokens[index];

    index += optionsWithValues.has(option) && !optionHasInlineValue(option) ? 2 : 1;

    if (option === "--") {
      break;
    }
  }

  return index;
};

export const shellEscapePair = (character, quote) => character === "\\" && quote !== "'";
