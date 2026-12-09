const commonMarkHtmlBlockTag =
  /^<\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:[ \t]|\/?>|$)/u;

const lowerAscii = (line) => line.replaceAll(/[A-Z]/gu, (character) => character.toLowerCase());

const blankLineHtmlBlock = (candidate, lower, paragraphOpen) => {
  if (commonMarkHtmlBlockTag.test(lower)) {
    return { blank: true };
  }

  if (paragraphOpen) {
    return null;
  }

  const closingTag = /^<\/[A-Za-z][A-Za-z0-9-]*[ \t]*>[ \t]*$/u;

  const openingTag =
    /^<[A-Za-z][A-Za-z0-9-]*(?:[ \t]+[A-Za-z_:][A-Za-z0-9_.:-]*(?:[ \t]*=[ \t]*(?:[^ "'=<>`]+|'[^']*'|"[^"]*"))?)*[ \t]*\/?>[ \t]*$/u;

  return closingTag.test(candidate) || openingTag.test(candidate) ? { blank: true } : null;
};

export const rawHtmlBlockOpener = (candidate, paragraphOpen) => {
  const lower = lowerAscii(candidate);

  if (/^<(?:pre|script|style|textarea)(?:[ \t]|>|$)/u.test(lower)) {
    return { end: /<\/(?:pre|script|style|textarea)>/u, lower: true };
  }

  if (candidate.startsWith("<!--")) {
    return { end: /-->/u };
  }

  if (candidate.startsWith("<?")) {
    return { end: /\?>/u };
  }

  if (/^<![A-Z]/u.test(candidate)) {
    return { end: />/u };
  }

  if (candidate.startsWith("<![CDATA[")) {
    return { end: /\]\]>/u };
  }

  return blankLineHtmlBlock(candidate, lower, paragraphOpen);
};

export const rawHtmlBlockEnded = (block, line) => {
  if (block.blank) {
    return line.trim() === "";
  }

  return block.end.test(block.lower ? lowerAscii(line) : line);
};
