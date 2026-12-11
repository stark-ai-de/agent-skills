import {
  backtickRunLength,
  hasClosingBacktickRun,
  isEscapedPunctuation,
} from "./legacy-markdown-code-spans.mjs";

const consumeInlineCode = (line, cursor, state) => {
  if (line[cursor] !== "`") {
    return 1;
  }

  const length = backtickRunLength(line, cursor);

  if (length === state.inlineCodeLength) {
    state.inlineCodeLength = 0;
  }

  return length;
};

const consumeVisible = (lines, lineIndex, cursor, state) => {
  const line = lines[lineIndex];

  if (state.inlineCodeLength) {
    return consumeInlineCode(line, cursor, state);
  }

  if (isEscapedPunctuation(line, cursor)) {
    return 2;
  }

  if (line[cursor] !== "`") {
    return 1;
  }

  const length = backtickRunLength(line, cursor);

  if (hasClosingBacktickRun(lines, lineIndex, cursor + length, length)) {
    state.inlineCodeLength = length;
  }

  return length;
};

export const stripHtmlComments = (state, lines, lineIndex) => {
  const line = lines[lineIndex];
  let visible = "";
  let cursor = 0;

  while (cursor < line.length) {
    if (state.inHtmlComment) {
      const end = line.indexOf("-->", cursor);

      if (end === -1) {
        return visible;
      }

      state.inHtmlComment = false;
      cursor = end + 3;
      continue;
    }

    if (!state.inlineCodeLength && line.startsWith("<!--", cursor)) {
      state.inHtmlComment = true;
      cursor += 4;
      continue;
    }

    const length = consumeVisible(lines, lineIndex, cursor, state);
    visible += line.slice(cursor, cursor + length);
    cursor += length;
  }

  return visible;
};
