import {
  backtickRunLength,
  hasClosingBacktickRun,
  isEscapedPunctuation,
} from "./legacy-markdown-code-spans.mjs";
import { decodeCommonMarkCharacterReferences } from "./legacy-markdown-entities.mjs";

const consumeBackticks = function consumeBackticks(context, cursor, state) {
  const { lines, lineIndex, line, stripMatchedCodeDelimiters } = context;
  const length = backtickRunLength(line, cursor);
  const end = cursor + length;
  const closing = state.inlineCodeLength === length;

  if (state.inlineCodeLength) {
    if (closing) {
      state.inlineCodeLength = 0;
    }

    return { end, text: stripMatchedCodeDelimiters && closing ? "" : line.slice(cursor, end) };
  }

  if (!hasClosingBacktickRun(lines, lineIndex, end, length)) {
    return null;
  }

  state.inlineCodeLength = length;

  return { end, text: stripMatchedCodeDelimiters ? "" : line.slice(cursor, end) };
};

const readLiteral = function readLiteral(context, cursor, state) {
  const { line } = context;

  if (state.inlineCodeLength) {
    if (line.charAt(cursor) === "`") {
      return consumeBackticks(context, cursor, state);
    }

    return { end: cursor + 1, text: line.charAt(cursor) };
  }

  if (isEscapedPunctuation(line, cursor)) {
    return { end: cursor + 2, text: line.slice(cursor, cursor + 2) };
  }

  if (line.charAt(cursor) === "`") {
    return consumeBackticks(context, cursor, state);
  }

  return null;
};

const decodeReferenceLine = function decodeReferenceLine(context, state) {
  const { line } = context;
  let rendered = "";
  let outside = "";
  let cursor = 0;

  while (cursor < line.length) {
    const literal = readLiteral(context, cursor, state);

    if (literal) {
      rendered += decodeCommonMarkCharacterReferences(outside) + literal.text;
      outside = "";
      cursor = literal.end;
    } else {
      outside += line.charAt(cursor);
      cursor += 1;
    }
  }

  return rendered + decodeCommonMarkCharacterReferences(outside);
};

export const decodeReferencesOutsideCodeSpans = function decodeReferencesOutsideCodeSpans(
  value,
  { stripMatchedCodeDelimiters = false } = {},
) {
  const lines = String(value).split(/\r?\n/u);
  const state = { inlineCodeLength: 0 };

  return lines
    .map((line, lineIndex) =>
      decodeReferenceLine({ lines, line, lineIndex, stripMatchedCodeDelimiters }, state),
    )
    .join("\n");
};
