const MAX_DIAGNOSTIC_CHARS = 512;

export const truncateDiagnostic = (value, limit = MAX_DIAGNOSTIC_CHARS) => {
  const text = [...String(value ?? "")]
    .map((character) => {
      const codePoint = character.codePointAt(0);

      return codePoint < 0x20 && ![0x09, 0x0a, 0x0d].includes(codePoint) ? "?" : character;
    })
    .join("");

  if (text.length <= limit) {
    return text;
  }

  return `${text.slice(0, Math.max(0, limit - 1))}…`;
};
