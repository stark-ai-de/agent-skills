import { fail } from "./export-errors.mjs";
import { decodeXmlEntities } from "./export-svg-entities.mjs";

const XML_NAME_RE = /^(?:[A-Za-z_][A-Za-z0-9_.-]*:)?[A-Za-z_][A-Za-z0-9_.-]*/u;
export const XML_WHITESPACE_RE = /^[\t\n\r ]*$/u;

export const xmlTagEnd = function xmlTagEnd(svg, start, label, code) {
  let quote = null;

  for (let index = start; index < svg.length; index += 1) {
    const character = svg[index];

    if (quote) {
      if (character === quote) {
        quote = null;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index;
    } else if (character === "<") {
      fail(code, `${label} contains malformed XML markup`);
    }
  }

  fail(code, `${label} contains unterminated XML markup`);
};

const skipWhitespace = function skipWhitespace(body, initialOffset) {
  let offset = initialOffset;

  while (offset < body.length && /[\t\n\r ]/u.test(body[offset])) {
    offset += 1;
  }

  return offset;
};

const readAttributeValue = function readAttributeValue(body, offset, { label, code }) {
  const quote = body[offset];

  if (quote !== '"' && quote !== "'") {
    fail(code, `${label} contains an unquoted attribute`);
  }

  const valueStart = offset + 1;
  const valueEnd = body.indexOf(quote, valueStart);

  if (valueEnd === -1) {
    fail(code, `${label} contains an unterminated attribute`);
  }

  const value = body.slice(valueStart, valueEnd);

  if (value.includes("<")) {
    fail(code, `${label} contains malformed attribute text`);
  }

  return { value, offset: valueEnd + 1 };
};

const readAttribute = function readAttribute(body, start, { label, code, attributes }) {
  const attributeMatch = body.slice(start).match(XML_NAME_RE);

  if (!attributeMatch) {
    fail(code, `${label} contains a malformed attribute name`);
  }

  const [attribute] = attributeMatch;

  if (attributes.has(attribute)) {
    fail(code, `${label} contains a duplicate attribute`);
  }

  let offset = skipWhitespace(body, start + attribute.length);

  if (body[offset] !== "=") {
    fail(code, `${label} contains an unassigned attribute`);
  }

  offset = skipWhitespace(body, offset + 1);

  return { attribute, ...readAttributeValue(body, offset, { label, code }) };
};

const parseAttributes = function parseAttributes(body, initialOffset, label, code) {
  const attributes = new Map();
  const rawAttributes = new Map();
  let offset = initialOffset;

  while (offset < body.length) {
    if (!/[\t\n\r ]/u.test(body[offset])) {
      fail(code, `${label} contains malformed element attributes`);
    }

    offset = skipWhitespace(body, offset);

    if (offset === body.length) {
      break;
    }

    const parsed = readAttribute(body, offset, { label, code, attributes });
    rawAttributes.set(parsed.attribute, parsed.value);
    attributes.set(parsed.attribute, decodeXmlEntities(parsed.value, label, code));
    ({ offset } = parsed);
  }

  return { attributes, rawAttributes };
};

export const parseXmlTag = function parseXmlTag(content, label, code) {
  if (content.startsWith("/")) {
    const closing = content.slice(1);
    const match = closing.match(XML_NAME_RE);

    if (!match || !XML_WHITESPACE_RE.test(closing.slice(match[0].length))) {
      fail(code, `${label} contains a malformed closing tag`);
    }

    return { attributes: new Map(), closing: true, name: match[0], selfClosing: false };
  }

  const selfClosing = content.endsWith("/");
  const body = selfClosing ? content.slice(0, -1) : content;
  const nameMatch = body.match(XML_NAME_RE);

  if (!nameMatch) {
    fail(code, `${label} contains a malformed opening tag`);
  }

  const [name] = nameMatch;
  const { attributes, rawAttributes } = parseAttributes(body, name.length, label, code);

  return { attributes, closing: false, name, rawAttributes, selfClosing };
};

export const resolveElementName = function resolveElementName(name, namespaces, label, code) {
  const separator = name.indexOf(":");
  const prefix = separator === -1 ? "" : name.slice(0, separator);
  const localName = separator === -1 ? name : name.slice(separator + 1);
  const namespace = namespaces.get(prefix);

  if (namespace === undefined) {
    fail(code, `${label} contains an undeclared XML namespace prefix`);
  }

  return { key: `${namespace}\u0000${localName}`, localName, namespace, rawName: name };
};
