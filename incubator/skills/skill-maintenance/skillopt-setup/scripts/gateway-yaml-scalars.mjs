const literals = new Map([
  ["null", null],
  ["true", true],
  ["false", false],
]);

const isQuoted = (value) => {
  const [first] = value;

  return (first === '"' || first === "'") && value.endsWith(first);
};

export const parseYamlScalar = (value) => {
  if (literals.has(value)) {
    return literals.get(value);
  }

  if (/^-?\d+(?:\.\d+)?$/u.test(value)) {
    return Number(value);
  }

  if (isQuoted(value)) {
    return value.slice(1, -1);
  }

  return value.startsWith("[") || value.startsWith("{") ? JSON.parse(value) : value;
};

const nextQuote = (quote, character, previous) => {
  if ((character !== "'" && character !== '"') || previous === "\\") {
    return quote;
  }

  return quote === character ? null : quote || character;
};

const stripYamlComment = (line) => {
  let quote = null;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    quote = nextQuote(quote, character, line[index - 1]);

    if (character === "#" && !quote) {
      return line.slice(0, index).trim();
    }
  }

  return line;
};

export const sourceLines = (text) =>
  text
    .split(/\r?\n/u)
    .map((raw) => {
      const [leadingSpaces] = /^ */u.exec(raw);

      return { indent: leadingSpaces.length, content: stripYamlComment(raw.trim()) };
    })
    .filter(({ content }) => content);
