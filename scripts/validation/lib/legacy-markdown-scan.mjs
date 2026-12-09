import { stripHtmlComments } from "./legacy-markdown-comments.mjs";
import {
  commonMarkContainerCandidate,
  commonMarkIndent,
  markdownFenceOpener,
} from "./legacy-markdown-containers.mjs";
import { interruptsInlineCodeSpan } from "./legacy-markdown-code-spans.mjs";
import { rawHtmlBlockEnded, rawHtmlBlockOpener } from "./legacy-markdown-html-blocks.mjs";
import { stripLinkReferenceDefinitions } from "./legacy-markdown-references.mjs";

const referenceBoundary = (text) => {
  let index = 0;
  let boundary = "\0legacy-link-reference-definition:0\0";

  while (text.includes(boundary)) {
    index += 1;
    boundary = `\0legacy-link-reference-definition:${index}\0`;
  }

  return boundary;
};

const closeFence = (state, candidate) => {
  const indent = commonMarkIndent(candidate);
  const content = indent.columns <= 3 ? candidate.slice(indent.offset) : "";
  const { char, length } = state.fence;
  const closing = new RegExp(`^${char}{${length},}[ \\t]*$`, "u");

  if (closing.test(content)) {
    state.fence = null;
  }
};

const consumesOpenBlock = (state, candidate, rawLine) => {
  if (state.fence) {
    closeFence(state, candidate);

    return true;
  }

  if (!state.htmlBlock) {
    return false;
  }

  if (
    rawHtmlBlockEnded(state.htmlBlock, candidate) ||
    rawHtmlBlockEnded(state.htmlBlock, rawLine)
  ) {
    state.htmlBlock = null;
  }

  state.paragraphOpen = false;

  return true;
};

const consumesNewRawBlock = (state, candidate, rawLine) => {
  const indent = commonMarkIndent(candidate);

  if (indent.columns >= 4) {
    return true;
  }

  const content = candidate.slice(indent.offset);
  const htmlOpener = rawHtmlBlockOpener(content, state.paragraphOpen);

  if (htmlOpener) {
    if (!rawHtmlBlockEnded(htmlOpener, rawLine)) {
      state.htmlBlock = htmlOpener;
    }

    state.paragraphOpen = false;

    return true;
  }

  state.fence = markdownFenceOpener(content);

  return Boolean(state.fence);
};

const visibleMarkdownLine = (lines, lineIndex, state, linkBoundary) => {
  const rawLine = lines[lineIndex];
  const candidate = commonMarkContainerCandidate(rawLine);

  if (consumesOpenBlock(state, candidate, rawLine)) {
    return "";
  }

  if (rawLine === linkBoundary) {
    state.paragraphOpen = false;

    return "";
  }

  if (!state.comment.inHtmlComment && consumesNewRawBlock(state, candidate, rawLine)) {
    return "";
  }

  const visible = stripHtmlComments(state.comment, lines, lineIndex);
  const indent = commonMarkIndent(visible);

  if (indent.columns >= 4) {
    return "";
  }

  const opener = markdownFenceOpener(visible.slice(indent.offset));

  if (opener) {
    state.fence = opener;

    return "";
  }

  state.paragraphOpen = visible.trim() !== "" && !interruptsInlineCodeSpan(visible);

  return visible;
};

export const scanMarkdown = (text) => {
  const boundary = referenceBoundary(text);
  const lines = stripLinkReferenceDefinitions(text, boundary).split(/\r?\n/u);

  const state = {
    comment: { inHtmlComment: false, inlineCodeLength: 0 },
    fence: null,
    htmlBlock: null,
    paragraphOpen: false,
  };

  return lines.map((_, index) => visibleMarkdownLine(lines, index, state, boundary));
};
