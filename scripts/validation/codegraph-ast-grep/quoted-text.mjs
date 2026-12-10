import { shellEscapePair } from "./shell-token-positions.mjs";

export const consumeQuotedCharacter = (state, character, escapePair, context) => {
  if (state.escaped) {
    state.escaped = false;

    return "escaped";
  }

  if (escapePair(character, state.quote, context)) {
    state.escaped = true;

    return "escape";
  }

  if (state.quote) {
    if (character === state.quote) {
      state.quote = null;

      return "quote";
    }

    return "quoted";
  }

  if (character === "'" || character === '"') {
    state.quote = character;

    return "quote";
  }

  return null;
};

export const unquotedCharacters = function* unquotedCharacters(text, escapePair) {
  const state = { quote: null, escaped: false };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (!consumeQuotedCharacter(state, character, escapePair)) {
      yield { index, character };
    }
  }
};

export const serializedEscapePair = (character, quote) => character === "\\" && quote === '"';

const doubleQuoteEscapes = new Set(["$", "`", '"', "\\", "\n"]);

export const shellTokenEscape = (character, quote, { current, next }) => {
  const windowsDrivePath = quote === null && /^[A-Za-z]:/u.test(current);
  const literalInDoubleQuotes = quote === '"' && !doubleQuoteEscapes.has(next);

  return shellEscapePair(character, quote) && !windowsDrivePath && !literalInDoubleQuotes;
};
