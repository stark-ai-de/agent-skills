import fs from "node:fs";

const MAX_MARKDOWN_FILE_BYTES = 1024 * 1024;

const blockHtmlTags =
  "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";

const blockHtml = new RegExp(`^ {0,3}</?(?:${blockHtmlTags})(?:\\s|/?>|$)`, "u");
const rawHtml = /^<(?:script|pre|style|textarea)(?:\s|>|$)/u;
const rawEnd = /<\/(?:script|pre|style|textarea)\s*>/u;

const htmlRegions = [
  [/^<!--/u, /-->/u],
  [/^<\?/u, /\?>/u],
  [/^<!\[CDATA\[/iu, /\]\]>/u],
  [/^<![A-Z]/u, />/u],
];

const asciiLower = (text) => text.replaceAll(/[A-Z]/gu, (character) => character.toLowerCase());

const fenceMarker = (line) => {
  const match = /^ {0,3}(?<marker>`{3,}|~{3,})(?<suffix>.*)$/u.exec(line);

  if (!match) {
    return null;
  }

  const { marker, suffix } = match.groups;
  const [character] = marker;

  if (character === "`" && suffix.includes("`")) {
    return null;
  }

  return { character, length: marker.length, suffix };
};

const closesFence = (fence, marker) =>
  marker?.character === fence.character &&
  marker.length >= fence.length &&
  marker.suffix.trim() === "";

const htmlBlock = (line) => {
  const prefix = /^ {0,3}(?<prefix>.*)$/u.exec(line)?.groups.prefix;

  if (prefix === undefined) {
    return null;
  }

  if (rawHtml.test(asciiLower(prefix))) {
    return { end: rawEnd, caseInsensitive: true };
  }

  for (const [start, end] of htmlRegions) {
    if (start.test(prefix)) {
      return { end };
    }
  }

  const genericBlock = /^ {0,3}<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>\s*$/u;

  return blockHtml.test(asciiLower(line)) || genericBlock.test(line) ? { end: null } : null;
};

const endsHtmlBlock = (block, line) => {
  if (!block.end) {
    return line.trim() === "";
  }

  return block.end.test(block.caseInsensitive ? asciiLower(line) : line);
};

const consumeOpenBlock = (line, state) => {
  if (state.html) {
    state.html = endsHtmlBlock(state.html, line) ? null : state.html;

    return true;
  }

  if (state.fence) {
    const marker = fenceMarker(line);

    state.fence = closesFence(state.fence, marker) ? null : state.fence;

    return true;
  }

  return false;
};

const retainVisibleLine = (line, state, visible) => {
  if (consumeOpenBlock(line, state)) {
    return;
  }

  const marker = fenceMarker(line);

  if (marker) {
    state.fence = marker;

    return;
  }

  if (/^(?: {4}|\t)/u.test(line)) {
    return;
  }

  const block = htmlBlock(line);

  if (block) {
    state.html = block.end && endsHtmlBlock(block, line) ? null : block;

    return;
  }

  visible.push(line);
};

export const readVisibleMarkdown = (file) => {
  const stat = fs.statSync(file);

  if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_MARKDOWN_FILE_BYTES) {
    throw new Error(
      `Markdown must be a nonempty file no larger than ${MAX_MARKDOWN_FILE_BYTES} bytes`,
    );
  }

  let source;

  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(file));
  } catch {
    throw new Error("Markdown is not valid UTF-8");
  }

  const visible = [];
  const state = { fence: null, html: null };

  for (const line of source.split(/\r?\n/u)) {
    retainVisibleLine(line, state, visible);
  }

  return visible.join("\n");
};
