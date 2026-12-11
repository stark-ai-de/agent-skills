export const parseKeyValues = function parseKeyValues(parts) {
  const values = {};

  for (const part of parts) {
    const match = part.match(/^(?<key>[A-Za-z_][A-Za-z0-9_]*)=(?<value>\d+)$/u);

    if (!match) {
      throw new Error(`invalid key=value token ${JSON.stringify(part)}`);
    }

    values[match.groups.key] = Number(match.groups.value);
  }

  return values;
};

export const decodeMarkdownEscapes = function decodeMarkdownEscapes(value) {
  return value.replaceAll(/\\(?<punctuation>[\\`*_[\]{}()#+\-.!])/gu, "$<punctuation>");
};
