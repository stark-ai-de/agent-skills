import { stripShellComment } from "./command-comments.mjs";

const quotes = new Set(["'", '"']);
const boundary = /[\s|;&<>]/u;

const readQuotedDelimiter = (text, start) => {
  const quote = text[start];
  let word = "";
  let index = start + 1;

  while (index < text.length) {
    const character = text[index];

    if (character === quote) {
      return { word, next: index + 1 };
    }

    if (character === "\\" && quote !== "'") {
      index += 1;
    }

    word += text[index] ?? "";
    index += 1;
  }

  return null;
};

const readDelimiterFragment = (text, index) => {
  if (quotes.has(text[index])) {
    const quoted = readQuotedDelimiter(text, index);

    return quoted && { ...quoted, quoted: true };
  }

  if (text[index] === "\\") {
    const character = text[index + 1];

    return character === undefined ? null : { word: character, next: index + 2, quoted: true };
  }

  return { word: text[index], next: index + 1, quoted: false };
};

const readDelimiter = (text, start) => {
  let index = start;
  let delimiter = "";
  let quoted = false;

  while (index < text.length && !boundary.test(text[index])) {
    const fragment = readDelimiterFragment(text, index);

    if (!fragment) {
      return null;
    }

    delimiter += fragment.word;
    quoted ||= fragment.quoted;
    index = fragment.next;
  }

  return delimiter ? { delimiter, quoted } : null;
};

const parseHeredocStart = (line) => {
  const code = stripShellComment(line);
  const match = /<<(?<stripTabs>-)?[ \t]*/u.exec(code);

  if (!match) {
    return null;
  }

  const start = match.index + match[0].length;
  const parsed = readDelimiter(code, start);

  return parsed && { ...parsed, stripTabs: Boolean(match.groups.stripTabs) };
};

const findClosingLine = (lines, start, { stripTabs, delimiter }) =>
  lines.findIndex((candidate, index) => {
    if (index <= start) {
      return false;
    }

    const normalized = stripTabs ? candidate.replace(/^\t+/u, "") : candidate;

    return normalized === delimiter;
  });

export const heredocExpansionBodies = (text) => {
  const bodies = [];
  const lines = text.split(/\r?\n/u);

  for (let index = 0; index < lines.length; index += 1) {
    const heredoc = parseHeredocStart(lines[index]);

    if (!heredoc) {
      continue;
    }

    const closing = findClosingLine(lines, index, heredoc);

    if (closing === -1) {
      continue;
    }

    if (!heredoc.quoted) {
      bodies.push(lines.slice(index + 1, closing).join("\n"));
    }

    index = closing;
  }

  return bodies;
};

export const stripShellHeredocs = (text, pipelineRunsShell) => {
  const kept = [];
  const lines = text.split(/\r?\n/u);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    kept.push(line);

    const heredoc = parseHeredocStart(line);

    if (!heredoc || pipelineRunsShell(line)) {
      continue;
    }

    const closing = findClosingLine(lines, index, heredoc);

    // Unterminated delimiters leave the following lines available for command scanning.
    if (closing !== -1) {
      index = closing;
    }
  }

  return kept.join("\n");
};
