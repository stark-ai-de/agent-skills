import { invalidArtifact } from "./render-artifact-file.mjs";
import { xmlAttributes } from "./render-svg-attributes.mjs";
import { xmlTagEnd } from "./render-svg-xml.mjs";

const MAX_SVG_ELEMENTS = 100_000;
const MAX_SVG_DEPTH = 256;

const closeElement = function closeElement(raw, state) {
  const name = raw.slice(1).trim();

  if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/u.test(name)) {
    invalidArtifact("SVG", "invalid closing tag");
  }

  if (state.stack.pop() !== name) {
    invalidArtifact("SVG", `mismatched closing tag ${name}`);
  }

  if (state.stack.length === 0) {
    state.rootClosed = true;
  }
};

const recordRoot = function recordRoot(name, attributes, state) {
  if (state.rootSeen || state.rootClosed || name !== "svg") {
    invalidArtifact("SVG", "root element is not svg");
  }

  if (attributes.get("xmlns") !== "http://www.w3.org/2000/svg") {
    invalidArtifact("SVG", "root has no SVG namespace");
  }

  state.rootSeen = true;
  state.rootAttributes = attributes;
};

const pushElement = function pushElement(name, selfClosing, state) {
  if (selfClosing) {
    if (state.stack.length === 0) {
      state.rootClosed = true;
    }

    return;
  }

  state.stack.push(name);

  if (state.stack.length > MAX_SVG_DEPTH) {
    invalidArtifact("SVG", "nesting depth exceeds limit");
  }
};

const openElement = function openElement(raw, state, onElement) {
  const selfClosing = /\/\s*$/u.test(raw);
  const tag = selfClosing ? raw.replace(/\/\s*$/u, "").trimEnd() : raw;
  const match = /^[A-Za-z_][A-Za-z0-9_.:-]*/u.exec(tag);

  if (!match) {
    invalidArtifact("SVG", "invalid element name");
  }

  const [name] = match;
  const attributes = xmlAttributes(tag.slice(name.length));

  if (state.stack.length === 0) {
    recordRoot(name, attributes, state);
  }

  state.elementCount += 1;

  if (state.elementCount > MAX_SVG_ELEMENTS) {
    invalidArtifact("SVG", "element count exceeds limit");
  }

  if (onElement) {
    onElement({ name, attributes, parentName: state.stack.at(-1) || null });
  }

  pushElement(name, selfClosing, state);
};

export const readSvgElement = function readSvgElement(text, open, state, onElement) {
  const close = xmlTagEnd(text, open);
  const raw = text.slice(open + 1, close).trim();

  if (!raw) {
    invalidArtifact("SVG", "empty tag");
  }

  if (raw.startsWith("/")) {
    closeElement(raw, state);
  } else {
    openElement(raw, state, onElement);
  }

  return close + 1;
};
