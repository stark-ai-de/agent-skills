export const MAX_MARKDOWN_IMAGE_SYNTAX_BYTES = 64 * 1024;

export const normalizeReferenceLabel = function normalizeReferenceLabel(value) {
  return String(value)
    .replaceAll(/\\(?<escaped>[\\[\]])/gu, "$<escaped>")
    .trim()
    .replaceAll(/\s+/gu, " ")
    .toLowerCase();
};

export const isEscapedAt = function isEscapedAt(text, index) {
  let backslashes = 0;

  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }

  return backslashes % 2 === 1;
};

export const parseBracket = function parseBracket(text, openIndex) {
  let depth = 1;
  let cursor = openIndex + 1;
  const limit = Math.min(text.length, openIndex + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);

  while (cursor < limit) {
    if (text[cursor] === "\\" && cursor + 1 < limit) {
      cursor += 2;
      continue;
    }

    if (text[cursor] === "[") {
      depth += 1;
    } else if (text[cursor] === "]") {
      depth -= 1;

      if (depth === 0) {
        return {
          value: text.slice(openIndex + 1, cursor),
          end: cursor + 1,
        };
      }
    }

    cursor += 1;
  }

  return null;
};
