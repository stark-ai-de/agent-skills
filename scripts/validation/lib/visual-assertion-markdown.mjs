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

  const finish = () => {
    if (current) {
      items.push(current);
      current = null;
    }
  };

  for (const line of text.split(/\r?\n/u)) {
    const bullet = line.match(/^\s*[-*]\s+(?<text>.+)$/u);

    if (bullet) {
      finish();
      current = bullet.groups.text.trim();
      continue;
    }

    if (current && /^\s+\S/u.test(line)) {
      current = `${current} ${line.trim()}`;
      continue;
    }

    finish();
  }

  finish();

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

const deterministicAssertionKinds = new Set([
  "contains",
  "not_contains",
  "regex",
  "section",
  "path",
]);

export const validateDeterministicAssertions = (deterministic, relative, errors) => {
  const invalidAssertions = deterministic.flatMap((assertion) => {
    const separator = assertion.indexOf(":");
    const kind = separator === -1 ? assertion : assertion.slice(0, separator).trim();
    const value = separator === -1 ? "" : assertion.slice(separator + 1).trim();

    if (!deterministicAssertionKinds.has(kind) || !value) {
      return [`${relative}: unsupported deterministic assertion: ${assertion}`];
    }

    const regexError = kind === "regex" ? deterministicRegexError(value) : null;

    return regexError
      ? [`${relative}: invalid deterministic regex ${JSON.stringify(value)}: ${regexError}`]
      : [];
  });

  errors.push(...invalidAssertions);
};
