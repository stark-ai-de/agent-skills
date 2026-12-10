import { readQuotedWord } from "./quoted-text.mjs";
import { findHeredocEnd, shellEscapePair } from "./shell-token-positions.mjs";
import { stripShellComment } from "./command-comments.mjs";

const quotes = new Set(["'", '"']);
const boundary = /[\s|;&<>]/u;

const readDelimiterFragment = (text, index) => {
  if (quotes.has(text[index])) {
    const quoted = readQuotedWord(text, index, { escapePair: shellEscapePair });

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

export const heredocExpansionBodies = (text) => {
  const bodies = [];
  const lines = text.split(/\r?\n/u);

  for (let index = 0; index < lines.length; index += 1) {
    const heredoc = parseHeredocStart(lines[index]);

    if (!heredoc) {
      continue;
    }

    const closing = findHeredocEnd(lines, index, heredoc);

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

    const closing = findHeredocEnd(lines, index, heredoc);

    // Unterminated delimiters leave the following lines available for command scanning.
    if (closing !== -1) {
      index = closing;
    }
  }

  return kept.join("\n");
};
