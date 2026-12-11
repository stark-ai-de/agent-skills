const closingQuote = (raw, start) => {
  let index = start + 1;

  while (index < raw.length) {
    const char = raw[index];

    if (char === '"') {
      return index;
    }

    index += char === "\\" ? 2 : 1;
  }

  return -1;
};

export const jsonValueStringTokens = (raw) => {
  const tokens = [];
  let start = raw.indexOf('"');

  while (start !== -1) {
    const end = closingQuote(raw, start);

    if (end === -1) {
      break;
    }

    const lexeme = raw.slice(start, end + 1);

    try {
      tokens.push({ decoded: JSON.parse(lexeme), encoded: lexeme.slice(1, -1) });
    } catch {
      // The enclosing JSON parser decides whether this text is a valid evidence record.
    }

    start = raw.indexOf('"', end + 1);
  }

  return tokens;
};
