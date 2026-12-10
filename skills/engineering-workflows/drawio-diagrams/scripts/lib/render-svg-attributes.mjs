import { invalidArtifact } from "./render-artifact-file.mjs";
import { decodeXmlReferences, validateXmlReferences } from "./render-svg-xml.mjs";

const skipWhitespace = function skipWhitespace(raw, start) {
  let cursor = start;

  while (/\s/u.test(raw.charAt(cursor))) {
    cursor += 1;
  }

  return cursor;
};

const readAttributeName = function readAttributeName(raw, cursor) {
  const match = /^[A-Za-z_:][A-Za-z0-9_.:-]*/u.exec(raw.slice(cursor));

  if (!match) {
    invalidArtifact("SVG", "invalid attribute name");
  }

  const [name] = match;

  return name;
};

const readAttributeValue = function readAttributeValue(raw, start, name) {
  const equals = skipWhitespace(raw, start);

  if (raw.charAt(equals) !== "=") {
    invalidArtifact("SVG", `attribute ${name} has no value`);
  }

  const cursor = skipWhitespace(raw, equals + 1);
  const quote = raw.charAt(cursor);

  if (quote !== '"' && quote !== "'") {
    invalidArtifact("SVG", `attribute ${name} is not quoted`);
  }

  const end = raw.indexOf(quote, cursor + 1);

  if (end === -1) {
    invalidArtifact("SVG", `attribute ${name} is unterminated`);
  }

  const value = raw.slice(cursor + 1, end);

  if (value.includes("<")) {
    invalidArtifact("SVG", `attribute ${name} contains <`);
  }

  validateXmlReferences(value, `attribute ${name}`);

  return { value: decodeXmlReferences(value), end };
};

export const xmlAttributes = function xmlAttributes(raw) {
  const attributes = new Map();
  let cursor = skipWhitespace(raw, 0);

  while (cursor < raw.length) {
    const name = readAttributeName(raw, cursor);

    if (attributes.has(name)) {
      invalidArtifact("SVG", `duplicate attribute ${name}`);
    }

    const { value, end } = readAttributeValue(raw, cursor + name.length, name);
    attributes.set(name, value);
    cursor = skipWhitespace(raw, end + 1);
  }

  return attributes;
};

const positiveSvgLength = function positiveSvgLength(value) {
  const match = String(value || "")
    .trim()
    .match(/^\+?(?<dimension>\d+(?:\.\d*)?|\.\d+)(?:[A-Za-z%]+)?$/u);

  return Boolean(match && Number.isFinite(Number(match[1])) && Number(match[1]) > 0);
};

export const embeddedSvgHasUsableBounds = function embeddedSvgHasUsableBounds(attributes) {
  if (!attributes) {
    return false;
  }

  const viewBox = attributes.get("viewBox") || attributes.get("viewbox");

  if (viewBox) {
    const values = String(viewBox)
      .trim()
      .split(/[\s,]+/u)
      .filter(Boolean)
      .map(Number);

    if (
      values.length === 4 &&
      values.every(Number.isFinite) &&
      values.slice(2).every((dimension) => dimension > 0)
    ) {
      return true;
    }
  }

  return positiveSvgLength(attributes.get("width")) && positiveSvgLength(attributes.get("height"));
};

const MAX_DIMENSION = 32_768;

export const parseRasterDimension = function parseRasterDimension(value, label) {
  const match = String(value || "")
    .trim()
    .match(/^(?<dimension>\d+(?:\.\d+)?)(?:px)?$/u);

  if (!match) {
    throw new Error(`SVG ${label} must be a positive px dimension`);
  }

  const dimension = Math.ceil(Number(match[1]));

  if (!Number.isSafeInteger(dimension) || dimension <= 0 || dimension > MAX_DIMENSION) {
    throw new Error(`SVG ${label} exceeds the ${MAX_DIMENSION}px raster limit`);
  }

  return dimension;
};
