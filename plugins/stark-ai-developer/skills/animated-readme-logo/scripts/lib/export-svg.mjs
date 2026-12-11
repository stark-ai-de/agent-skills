import { openElement, closeElement } from "./export-svg-elements.mjs";
import { collectText, consumeSpecialMarkup } from "./export-svg-markup.mjs";
import { assertXmlCharacters, isXmlCodePoint } from "./export-svg-entities.mjs";
import { parseXmlTag, xmlTagEnd } from "./export-svg-tags.mjs";
import { fail } from "./export-errors.mjs";

const LOCAL_FRAGMENT_RE = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/u;

const consumeTag = function consumeTag(svg, opening, state) {
  const { label, code } = state;
  const end = xmlTagEnd(svg, opening + 1, label, code);
  const tag = parseXmlTag(svg.slice(opening + 1, end), label, code);

  if (tag.closing) {
    closeElement(tag, state);
  } else {
    openElement(tag, state);
  }

  return end + 1;
};

const assertComplete = function assertComplete(state) {
  if (!state.root || !state.rootClosed || state.stack.length !== 0) {
    fail(state.code, `${state.label} must contain one complete, well-formed SVG root`);
  }
};

export const parseSvgDocument = function parseSvgDocument(input, label, code) {
  const svg = input.startsWith("\uFEFF") ? input.slice(1) : input;

  assertXmlCharacters(svg, label, code);

  const state = {
    label,
    code,
    stack: [],
    namespaceStack: [],
    cssValues: [],
    ids: new Set(),
    references: [],
    root: null,
    rootClosed: false,
    documentNamespace: null,
    sawXmlDeclaration: false,
  };

  let offset = 0;

  while (offset < svg.length) {
    const opening = svg.indexOf("<", offset);
    const text = opening === -1 ? svg.slice(offset) : svg.slice(offset, opening);
    collectText(text, state);

    if (opening === -1) {
      break;
    }

    const specialEnd = consumeSpecialMarkup(svg, opening, state);

    if (specialEnd !== -1) {
      offset = specialEnd;
      continue;
    }

    offset = consumeTag(svg, opening, state);
  }

  assertComplete(state);

  return {
    cssValues: state.cssValues,
    ids: state.ids,
    references: state.references,
    root: state.root,
  };
};

const decodeCssEscapes = function decodeCssEscapes(value) {
  return value
    .replaceAll(/\\(?<digits>[\dA-Fa-f]{1,6})(?:\r\n|[\t\n\f\r ])?/gu, (_match, digits) => {
      const codePoint = Number.parseInt(digits, 16);

      return isXmlCodePoint(codePoint) ? String.fromCodePoint(codePoint) : "\uFFFD";
    })
    .replaceAll(/\\(?:\r\n|[\n\f\r])/gu, "")
    .replaceAll(/\\(?<escaped>[\s\S])/gu, "$<escaped>");
};

const cssTarget = function cssTarget(value) {
  const target = value.trim();

  if (
    target.length >= 2 &&
    ((target.startsWith('"') && target.endsWith('"')) ||
      (target.startsWith("'") && target.endsWith("'")))
  ) {
    return target.slice(1, -1).trim();
  }

  return target;
};

const cssReferences = function cssReferences(cssValue, label, code) {
  const decodedCss = decodeCssEscapes(cssValue).replaceAll(/\/\*[\s\S]*?\*\//gu, "");

  if (/@import\b/iu.test(decodedCss)) {
    fail(code, `${label} contains an external or indirect reference`);
  }

  return [...decodedCss.matchAll(/url\((?<url>[^)]*)\)/giu)].map((match) => cssTarget(match[1]));
};

export const assertLocalReferences = function assertLocalReferences(document, label, code) {
  const localReferences = [...document.references];

  for (const cssValue of document.cssValues) {
    for (const reference of cssReferences(cssValue, label, code)) {
      localReferences.push(reference);
    }
  }

  for (const target of localReferences) {
    if (!LOCAL_FRAGMENT_RE.test(target) || !document.ids.has(target.slice(1))) {
      fail(code, `${label} contains an external, encoded, or unresolved reference`);
    }
  }
};
