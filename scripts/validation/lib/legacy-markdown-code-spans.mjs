import { commonMarkIndent } from "./legacy-markdown-containers.mjs";
import { rawHtmlBlockOpener } from "./legacy-markdown-html-blocks.mjs";

const commonMarkEscapablePunctuation = new Set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~".split(""));

export const isEscapedPunctuation = (line, cursor) =>
  line[cursor] === "\\" && commonMarkEscapablePunctuation.has(line[cursor + 1] ?? "");

export const backtickRunLength = (line, offset) => {
  let end = offset;

  while (line[end] === "`") {
    end += 1;
  }

  return end - offset;
};

export const interruptsInlineCodeSpan = (line) => {
  if (!line.trim()) {
    return true;
  }

  const indent = commonMarkIndent(line);

  if (indent.columns > 3) {
    return false;
  }

  const candidate = line.slice(indent.offset);
  const thematicBreak = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u;
  const blockMarker = /^(?:#{1,6}(?:[ \t]|$)|`{3,}|~{3,}|>|[-+*][ \t]+|\d{1,9}[.)][ \t]+)/u;

  return (
    Boolean(rawHtmlBlockOpener(candidate, true)) ||
    thematicBreak.test(candidate) ||
    blockMarker.test(candidate)
  );
};

const hasMatchingRun = (line, offset, length) => {
  let cursor = line.indexOf("`", offset);

  while (cursor !== -1) {
    const runLength = backtickRunLength(line, cursor);

    if (runLength === length) {
      return true;
    }

    cursor = line.indexOf("`", cursor + runLength);
  }

  return false;
};

export const hasClosingBacktickRun = (lines, lineIndex, offset, length) => {
  for (let index = lineIndex; index < lines.length; index += 1) {
    const line = lines[index];

    if (index > lineIndex && interruptsInlineCodeSpan(line)) {
      return false;
    }

    if (hasMatchingRun(line, index === lineIndex ? offset : 0, length)) {
      return true;
    }
  }

  return false;
};

export const inlineTokenAt = (lines, lineIndex, cursor) => {
  const line = lines[lineIndex];

  if (isEscapedPunctuation(line, cursor)) {
    return { kind: "escape", text: line.slice(cursor, cursor + 2), length: 2 };
  }

  if (line[cursor] !== "`") {
    return;
  }

  const length = backtickRunLength(line, cursor);

  return {
    kind: "backtick",
    text: line.slice(cursor, cursor + length),
    length,
    closed: hasClosingBacktickRun(lines, lineIndex, cursor + length, length),
  };
};
