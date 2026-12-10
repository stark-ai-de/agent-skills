const visibleControlCharacters = function visibleControlCharacters(value) {
  return [...String(value)]
    .map((character) => {
      const code = character.codePointAt(0);

      if (character === "\n") {
        return "\\n";
      }

      if (character === "\r") {
        return "\\r";
      }

      if (character === "\t") {
        return "\\t";
      }

      if (character === "\f") {
        return "\\f";
      }

      if (code < 0x20 || code === 0x7f) {
        return `\\u${code.toString(16).padStart(4, "0")}`;
      }

      return character;
    })
    .join("");
};

export const markdownCode = function markdownCode(value) {
  const visible = visibleControlCharacters(value);

  if (!/[`|&<>]/u.test(visible)) {
    return `\`${visible}\``;
  }

  return `<code>${visible
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("|", "&#124;")
    .replaceAll("`", "&#96;")}</code>`;
};
