import { invalidArtifact } from "./render-artifact-file.mjs";
import { readXmlDeclaration } from "./render-svg-declarations.mjs";
import { readSvgElement } from "./render-svg-elements.mjs";
import {
  decodeXmlReferences,
  validateXmlCharacters,
  validateXmlReferences,
} from "./render-svg-xml.mjs";

const readText = function readText(body, stack, onText) {
  validateXmlReferences(body, "text");

  if (stack.length === 0 && /\S/u.test(body)) {
    invalidArtifact("SVG", "text appears outside the root element");
  }

  if (stack.length > 0 && onText && body) {
    onText({ text: decodeXmlReferences(body), parentName: stack.at(-1) });
  }
};

const verifyRoot = function verifyRoot(state) {
  if (!state.rootSeen || !state.rootClosed || state.stack.length !== 0) {
    invalidArtifact("SVG", "root element is missing or unclosed");
  }
};

export const validateSvgXml = function validateSvgXml(
  source,
  { onElement = null, onText = null } = {},
) {
  const text = source.replace(/^\uFEFF/u, "");
  validateXmlCharacters(text);

  const state = {
    stack: [],
    rootSeen: false,
    rootClosed: false,
    doctypeSeen: false,
    declarationSeen: false,
    elementCount: 0,
    rootAttributes: null,
  };

  let cursor = 0;

  while (cursor < text.length) {
    const open = text.indexOf("<", cursor);

    if (open === -1) {
      readText(text.slice(cursor), state.stack, onText);
      break;
    }

    readText(text.slice(cursor, open), state.stack, onText);
    cursor =
      readXmlDeclaration(text, open, state, onText) ?? readSvgElement(text, open, state, onElement);
  }

  verifyRoot(state);

  return { rootAttributes: state.rootAttributes };
};
