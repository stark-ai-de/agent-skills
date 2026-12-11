const stripFixedLineWrappers = (line) => {
  let result = line;

  for (;;) {
    const next = result
      .replace(/^[ \t]*(?:(?:line|row)[ \t]+)?\d{1,8}[ \t]*(?:\||:|=>)[ \t]*/u, "")
      .replace(/^[ \t]*\[[A-Za-z0-9_.-]{1,32}\][ \t]+/u, "");

    if (next === result) {
      return result;
    }

    result = next;
  }
};

const parseLineWrapper = (line) => {
  const match =
    /^[ \t]*(?<label>[A-Za-z][A-Za-z0-9_.-]{0,31})(?<separator>[ \t]*(?::|\||=>)[ \t]*)(?<value>.*)$/u.exec(
      line,
    );

  if (!match) {
    return null;
  }

  const { label, separator, value } = match.groups;

  return { signature: `${label}${separator.trim()}`, value };
};

const countSignatures = (wrappers) => {
  const counts = new Map();

  for (const wrapper of wrappers.filter(Boolean)) {
    const { signature } = wrapper;
    counts.set(signature, (counts.get(signature) ?? 0) + 1);
  }

  return counts;
};

export const stripRepeatedLineWrappers = (raw) => {
  let current = raw;

  for (;;) {
    const lines = current.split(/\r?\n/u).map(stripFixedLineWrappers);
    const parsed = lines.map(parseLineWrapper);
    const counts = countSignatures(parsed);

    const next = lines
      .map((line, index) => {
        const match = parsed[index];

        return match && counts.get(match.signature) >= 2 ? match.value : line;
      })
      .join("\n");

    if (next === current) {
      return current;
    }

    current = next;
  }
};

export const stripStructuredStreamWrappers = (values) => {
  let current = values.map(stripFixedLineWrappers);

  for (;;) {
    const parsed = current.map(parseLineWrapper);
    const wrappers = parsed.filter(Boolean);
    const signatures = new Set(wrappers.map((entry) => entry.signature));

    if (signatures.size !== 1 || wrappers.length < 2) {
      return current;
    }

    const previous = current;
    const next = previous.map((value, index) => parsed[index]?.value ?? value);

    if (next.every((value, index) => value === previous[index])) {
      return current;
    }

    current = next;
  }
};
