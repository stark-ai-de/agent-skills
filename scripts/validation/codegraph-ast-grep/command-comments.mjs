const quoteMarks = new Set(["'", '"']);
const ambiguousConfigLanguages = new Set(["", "text", "plaintext", "config", "conf"]);
const hashCommentLanguages = new Set(["toml", "yaml", "yml", ...ambiguousConfigLanguages]);

const trimComment = (line, escapes, startsComment) => {
  let quote = null;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === "\\" && escapes(quote)) {
      index += 1;
    } else if (quote) {
      if (character === quote) {
        quote = null;
      }
    } else if (quoteMarks.has(character)) {
      quote = character;
    } else if (startsComment(line, index)) {
      return line.slice(0, index);
    }
  }

  return line;
};

export const stripShellComment = (line) =>
  trimComment(
    line,
    (quote) => quote !== "'",
    (value, index) =>
      value[index] === "#" && (index === 0 || /[\s|;&()<>]/u.test(value[index - 1])),
  );

const atConfigBoundary = (line, index) => index === 0 || /[\s,[\]{}]/u.test(line[index - 1]);

const configComment = (language) => {
  const jsonc = language === "jsonc";
  const toml = language === "toml";
  const slash = jsonc || ambiguousConfigLanguages.has(language);
  const hash = hashCommentLanguages.has(language);

  return (line, index) => {
    const boundary = atConfigBoundary(line, index);

    if (slash && (jsonc || boundary) && line.startsWith("//", index)) {
      return true;
    }

    return hash && (toml || boundary) && line[index] === "#";
  };
};

export const stripSerializedConfigComments = (text, language) => {
  const startsComment = configComment(language);

  return text
    .split(/\r?\n/u)
    .map((line) => trimComment(line, (quote) => quote === '"', startsComment))
    .join("\n");
};

const scalarEnd = (lines, start, baseIndent) => {
  let index = start;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim() && line.search(/\S/u) <= baseIndent) {
      break;
    }

    index += 1;
  }

  return index;
};

export const foldYamlBlockScalars = (text) => {
  const lines = text.split(/\r?\n/u);
  const folded = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^(?<indent>\s*)(?:-\s*|[^:#]+:\s*)>[+-]?\s*$/u.exec(line);

    if (!match) {
      folded.push(line);

      continue;
    }

    const start = index + 1;
    const end = scalarEnd(lines, start, match.groups.indent.length);

    const body = lines
      .slice(start, end)
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ");

    folded.push(`${match.groups.indent}${body}`);
    index = end - 1;
  }

  return folded.join("\n");
};
