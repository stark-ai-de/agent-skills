export const section = function section(text, heading) {
  const lines = text.split(/\r?\n/u);

  const start = lines.findIndex(
    (line) => line.trim().toLowerCase() === `## ${heading}`.toLowerCase(),
  );

  if (start === -1) {
    return "";
  }

  const collected = [];

  for (const line of lines.slice(start + 1)) {
    if (/^##\s+/u.test(line)) {
      break;
    }

    collected.push(line);
  }

  return collected.join("\n").trim();
};

export const bullets = function bullets(text) {
  const items = [];
  let current = null;

  for (const line of text.split(/\r?\n/u)) {
    const bullet = line.match(/^\s*[-*]\s+(?<text>.+)$/u);

    if (bullet) {
      if (current) {
        items.push(current);
      }

      current = bullet.groups.text.trim();
      continue;
    }

    if (current && /^\s+\S/u.test(line)) {
      current = `${current} ${line.trim()}`;
      continue;
    }

    if (current) {
      items.push(current);
      current = null;
    }
  }

  if (current) {
    items.push(current);
  }

  return items;
};

export const extractVisualAssertionLines = function extractVisualAssertionLines(markdown) {
  return bullets(section(markdown, "Visual Assertions"));
};

export const deterministicRegexError = function deterministicRegexError(value) {
  if (/\\\*/u.test(value)) {
    return "suspicious escaped asterisk; use .* for wildcard text or a contains assertion for a literal asterisk";
  }

  try {
    void new RegExp(value, "imu");

    return null;
  } catch (error) {
    return error.message;
  }
};
