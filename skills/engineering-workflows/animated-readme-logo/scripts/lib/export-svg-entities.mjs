import { fail } from "./export-errors.mjs";

const XML_ENTITIES = Object.freeze({
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
});

const XML_CONTROL_CHARACTERS = new Set([0x09, 0x0a, 0x0d]);

const XML_CHARACTER_RANGES = [
  [0x20, 0xd7_ff],
  [0xe0_00, 0xff_fd],
  [0x1_00_00, 0x10_ff_ff],
];

export const isXmlCodePoint = function isXmlCodePoint(codePoint) {
  return (
    XML_CONTROL_CHARACTERS.has(codePoint) ||
    XML_CHARACTER_RANGES.some(([first, last]) => codePoint >= first && codePoint <= last)
  );
};

export const assertXmlCharacters = function assertXmlCharacters(value, label, code) {
  for (const character of value) {
    if (!isXmlCodePoint(character.codePointAt(0))) {
      fail(code, `${label} contains a character forbidden by XML 1.0`);
    }
  }
};

const decodeEntity = function decodeEntity(entity, label, code) {
  if (Object.hasOwn(XML_ENTITIES, entity)) {
    return XML_ENTITIES[entity];
  }

  if (!/^#\d+$/u.test(entity) && !/^#x[\dA-Fa-f]+$/u.test(entity)) {
    fail(code, `${label} contains an unsupported XML entity`);
  }

  const radix = entity.startsWith("#x") ? 16 : 10;
  const digits = entity.slice(radix === 16 ? 2 : 1);
  const codePoint = Number.parseInt(digits, radix);

  if (!Number.isSafeInteger(codePoint) || !isXmlCodePoint(codePoint)) {
    fail(code, `${label} contains an invalid XML character reference`);
  }

  return String.fromCodePoint(codePoint);
};

export const decodeXmlEntities = function decodeXmlEntities(value, label, code) {
  let decoded = "";
  let offset = 0;

  while (offset < value.length) {
    const opening = value.indexOf("&", offset);

    if (opening === -1) {
      decoded += value.slice(offset);
      break;
    }

    decoded += value.slice(offset, opening);
    const end = value.indexOf(";", opening + 1);

    if (end === -1) {
      fail(code, `${label} contains malformed XML text`);
    }

    decoded += decodeEntity(value.slice(opening + 1, end), label, code);

    offset = end + 1;
  }

  return decoded;
};
