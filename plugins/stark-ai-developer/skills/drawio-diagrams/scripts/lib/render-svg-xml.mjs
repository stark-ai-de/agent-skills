import { invalidArtifact } from "./render-artifact-file.mjs";

const MAX_XML_TAG_CHARS = 1024 * 1024;

const XML_CONTROL_CHARACTERS = new Set([0x9, 0xa, 0xd]);

const XML_CHARACTER_RANGES = [
  [0x20, 0xd7_ff],
  [0xe0_00, 0xff_fd],
  [0x1_00_00, 0x10_ff_ff],
];

const XML_ENTITIES = new Map([
  ["&amp;", "&"],
  ["&apos;", "'"],
  ["&gt;", ">"],
  ["&lt;", "<"],
  ["&quot;", '"'],
]);

const isXmlCodePoint = function isXmlCodePoint(codePoint) {
  return (
    XML_CONTROL_CHARACTERS.has(codePoint) ||
    XML_CHARACTER_RANGES.some(([first, last]) => codePoint >= first && codePoint <= last)
  );
};

const parseCodePoint = function parseCodePoint(digits) {
  if (digits.startsWith("x")) {
    return Number.parseInt(digits.slice(1), 16);
  }

  return Number(digits);
};

const validateReference = function validateReference(reference, context) {
  if (XML_ENTITIES.has(reference)) {
    return;
  }

  const numeric = /^&#(?<digits>x[0-9A-Fa-f]+|[0-9]+);$/u.exec(reference);

  if (!numeric) {
    invalidArtifact("SVG", `${context} contains an invalid entity reference`);
  }

  const codePoint = parseCodePoint(numeric.groups.digits);

  if (!Number.isSafeInteger(codePoint) || !isXmlCodePoint(codePoint)) {
    invalidArtifact("SVG", `${context} contains an invalid character reference`);
  }
};

export const validateXmlCharacters = function validateXmlCharacters(text) {
  for (const character of text) {
    if (!isXmlCodePoint(character.codePointAt(0))) {
      invalidArtifact("SVG", "contains an illegal XML character");
    }
  }
};

export const validateXmlReferences = function validateXmlReferences(text, context) {
  let cursor = 0;

  while ((cursor = text.indexOf("&", cursor)) !== -1) {
    const end = text.indexOf(";", cursor + 1);

    if (end === -1 || end - cursor > 32) {
      invalidArtifact("SVG", `${context} contains an invalid entity reference`);
    }

    const reference = text.slice(cursor, end + 1);

    validateReference(reference, context);
    cursor = end + 1;
  }
};

export const decodeXmlReferences = function decodeXmlReferences(text) {
  return text.replaceAll(/&(?:amp|apos|gt|lt|quot|#(?:x[0-9A-Fa-f]+|[0-9]+));/gu, (reference) => {
    if (XML_ENTITIES.has(reference)) {
      return XML_ENTITIES.get(reference);
    }

    return String.fromCodePoint(parseCodePoint(reference.slice(2, -1)));
  });
};

const XML_QUOTES = new Set(['"', "'"]);

const validateTagCharacter = function validateTagCharacter(char, length) {
  if (char === "<") {
    invalidArtifact("SVG", "unexpected < inside a tag");
  }

  if (length > MAX_XML_TAG_CHARS) {
    invalidArtifact("SVG", "tag exceeds size limit");
  }
};

export const xmlTagEnd = function xmlTagEnd(text, start) {
  let quote = null;

  for (let index = start + 1; index < text.length; index += 1) {
    const char = text.charAt(index);

    if (quote) {
      quote = char === quote ? null : quote;
      continue;
    }

    if (XML_QUOTES.has(char)) {
      quote = char;
    } else if (char === ">") {
      return index;
    }

    validateTagCharacter(char, index - start);
  }

  invalidArtifact("SVG", "unterminated tag");
};
