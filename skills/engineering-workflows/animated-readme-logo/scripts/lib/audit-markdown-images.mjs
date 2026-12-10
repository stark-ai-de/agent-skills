import { lineNumberAt } from "./audit-image-definitions.mjs";
import { indexInRanges } from "./audit-ranges.mjs";
import {
  MAX_MARKDOWN_IMAGE_SYNTAX_BYTES,
  normalizeReferenceLabel,
  isEscapedAt,
  parseBracket,
} from "./audit-markdown-inline.mjs";
import { parseInlineImageDestination } from "./audit-markdown-destination.mjs";

const inlineImage = function inlineImage(markdown, start, alt, { lineOffsets, addBlock }) {
  const inline = parseInlineImageDestination(markdown, alt.end);

  if (!inline) {
    addBlock({
      type: "unparsed markdown image",
      line: lineNumberAt(lineOffsets, start),
      markup: markdown.slice(start, alt.end + 1),
      parseIssue: "inline destination could not be parsed within the syntax limit",
    });

    return Math.min(markdown.length, alt.end + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);
  }

  addBlock({
    type: "markdown image",
    line: lineNumberAt(lineOffsets, start),
    markup: markdown.slice(start, inline.end),
    urls: [inline.destination],
  });

  return inline.end;
};

const referenceImage = function referenceImage(markdown, start, alt, context) {
  const { lineOffsets, addBlock, definitions } = context;
  let label = alt.value;
  let { end } = alt;

  if (markdown[alt.end] === "[") {
    const explicit = parseBracket(markdown, alt.end);

    if (!explicit) {
      addBlock({
        type: "unparsed markdown image reference",
        line: lineNumberAt(lineOffsets, start),
        markup: markdown.slice(start, alt.end + 1),
        parseIssue: "reference label could not be parsed within the syntax limit",
      });

      return Math.min(markdown.length, alt.end + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);
    }

    label = explicit.value || alt.value;
    ({ end } = explicit);
  }

  const destination = definitions.get(normalizeReferenceLabel(label));
  addBlock({
    type: "markdown image reference",
    line: lineNumberAt(lineOffsets, start),
    markup: markdown.slice(start, end),
    ...(destination
      ? { urls: [destination] }
      : { parseIssue: "reference definition was not resolved" }),
  });

  return end;
};

const readImage = function readImage(markdown, start, context) {
  const alt = parseBracket(markdown, start + 1);

  if (!alt) {
    context.addBlock({
      type: "unparsed markdown image",
      line: lineNumberAt(context.lineOffsets, start),
      markup: "![",
      parseIssue: "alt text or label did not close within the syntax limit",
    });

    return Math.min(markdown.length, start + MAX_MARKDOWN_IMAGE_SYNTAX_BYTES);
  }

  return markdown[alt.end] === "("
    ? inlineImage(markdown, start, alt, context)
    : referenceImage(markdown, start, alt, context);
};

export const collectMarkdownImages = function collectMarkdownImages(markdown, context) {
  for (let cursor = 0; cursor < markdown.length;) {
    const start = markdown.indexOf("![", cursor);

    if (start === -1) {
      break;
    }

    cursor = start + 2;

    if (isEscapedAt(markdown, start) || indexInRanges(start, context.markdownSyntaxExclusions)) {
      continue;
    }

    cursor = readImage(markdown, start, context);
  }
};
