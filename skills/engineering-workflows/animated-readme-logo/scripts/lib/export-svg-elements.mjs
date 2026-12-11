import { collectAttributes } from "./export-svg-attributes.mjs";
import { fail } from "./export-errors.mjs";
import { resolveElementName } from "./export-svg-tags.mjs";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";
const XMLNS_NAMESPACE = "http://www.w3.org/2000/xmlns/";

const UNSUPPORTED_SVG_ELEMENTS = new Set([
  "audio",
  "canvas",
  "embed",
  "foreignObject",
  "iframe",
  "object",
  "script",
  "video",
]);

const DECLARATIVE_ANIMATION_SVG_ELEMENTS = new Set([
  "animate",
  "animatecolor",
  "animatemotion",
  "animatetransform",
  "discard",
  "mpath",
  "set",
]);

const invalidNamespace = function invalidNamespace(prefix, value) {
  return (
    prefix === "xmlns" ||
    value === "" ||
    value === XMLNS_NAMESPACE ||
    (prefix === "xml" && value !== XML_NAMESPACE) ||
    (prefix !== "xml" && value === XML_NAMESPACE)
  );
};

const declareNamespace = function declareNamespace(attribute, value, namespaces, { label, code }) {
  if (attribute === "xmlns") {
    if (value === XML_NAMESPACE || value === XMLNS_NAMESPACE) {
      fail(code, `${label} contains an invalid default XML namespace declaration`);
    }

    namespaces.set("", value);

    return;
  }

  if (!attribute.startsWith("xmlns:")) {
    return;
  }

  const prefix = attribute.slice("xmlns:".length);

  if (invalidNamespace(prefix, value)) {
    fail(code, `${label} contains an invalid XML namespace declaration`);
  }

  namespaces.set(prefix, value);
};

const namespacesForTag = function namespacesForTag(tag, state) {
  const namespaces = new Map(
    state.namespaceStack.at(-1) ?? [
      ["", ""],
      ["xml", XML_NAMESPACE],
    ],
  );

  for (const [attribute, value] of tag.attributes) {
    declareNamespace(attribute, value, namespaces, state);
  }

  return namespaces;
};

const validateRoot = function validateRoot(tag, elementName, state) {
  const { label, code } = state;

  if (state.root !== null || state.rootClosed || elementName.localName !== "svg") {
    fail(code, `${label} must contain exactly one SVG root`);
  }

  if (!["", SVG_NAMESPACE].includes(elementName.namespace)) {
    fail(code, `${label} root has an unsupported namespace`);
  }

  state.documentNamespace = elementName.namespace;
  state.root = { ...tag, elementName };
};

const validateElement = function validateElement(tag, elementName, state) {
  const { label, code, stack } = state;

  if (stack.length === 0) {
    validateRoot(tag, elementName, state);
  }

  if (elementName.namespace !== state.documentNamespace) {
    fail(code, `${label} contains an element outside the root SVG namespace`);
  }

  if (
    UNSUPPORTED_SVG_ELEMENTS.has(elementName.localName) ||
    DECLARATIVE_ANIMATION_SVG_ELEMENTS.has(elementName.localName.toLowerCase())
  ) {
    fail(code, `${label} contains active or unsupported content`);
  }
};

export const openElement = function openElement(tag, state) {
  const namespaces = namespacesForTag(tag, state);
  const elementName = resolveElementName(tag.name, namespaces, state.label, state.code);
  validateElement(tag, elementName, state);
  collectAttributes(tag, namespaces, state);

  if (tag.selfClosing) {
    if (state.stack.length === 0) {
      state.rootClosed = true;
    }
  } else {
    state.stack.push({ ...elementName, styleText: elementName.localName === "style" ? "" : null });
    state.namespaceStack.push(namespaces);
  }
};

export const closeElement = function closeElement(tag, state) {
  const { namespaceStack, stack, label, code, cssValues } = state;

  const namespaces =
    namespaceStack.at(-1) ??
    new Map([
      ["", ""],
      ["xml", XML_NAMESPACE],
    ]);

  const closingName = resolveElementName(tag.name, namespaces, label, code);

  if (stack.at(-1)?.key !== closingName.key || stack.at(-1)?.rawName !== closingName.rawName) {
    fail(code, `${label} contains mismatched XML tags`);
  }

  if (stack.at(-1).localName === "style") {
    cssValues.push(stack.at(-1).styleText);
  }

  stack.pop();
  namespaceStack.pop();

  if (stack.length === 0) {
    state.rootClosed = true;
  }
};
