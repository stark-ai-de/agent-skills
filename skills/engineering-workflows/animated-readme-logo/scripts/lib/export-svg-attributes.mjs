import { fail } from "./export-errors.mjs";

const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";

const CSS_URL_ATTRIBUTES = new Set([
  "clip-path",
  "cursor",
  "fill",
  "filter",
  "marker",
  "marker-end",
  "marker-mid",
  "marker-start",
  "mask",
  "stroke",
  "style",
]);

const attributeName = function attributeName(attribute, { namespaces, expandedAttributes, state }) {
  const { label, code } = state;
  const separator = attribute.indexOf(":");
  const prefix = separator === -1 ? null : attribute.slice(0, separator);
  const localName = separator === -1 ? attribute : attribute.slice(separator + 1);
  const namespace = prefix ? namespaces.get(prefix) : "";

  if (prefix && namespace === undefined) {
    fail(code, `${label} contains an undeclared XML namespace prefix`);
  }

  const expandedName = `${namespace}\u0000${localName}`;

  if (expandedAttributes.has(expandedName)) {
    fail(code, `${label} contains duplicate expanded XML attributes`);
  }

  expandedAttributes.add(expandedName);

  return { localName, namespace };
};

const collectIdentifier = function collectIdentifier(value, { localName, namespace }, state) {
  if (localName !== "id" || (namespace !== "" && namespace !== XML_NAMESPACE) || !value) {
    return;
  }

  if (state.ids.has(value)) {
    fail(state.code, `${state.label} contains a duplicate id`);
  }

  state.ids.add(value);
};

const recordAttribute = function recordAttribute(attribute, value, name, { tag, state }) {
  const { localName, namespace } = name;
  const { label, code, references, cssValues } = state;
  collectIdentifier(value, name, state);

  if (namespace === XML_NAMESPACE && localName === "base") {
    fail(code, `${label} contains an external or indirect reference base`);
  }

  if (localName === "href" && (namespace === "" || namespace === XLINK_NAMESPACE)) {
    references.push(tag.rawAttributes.get(attribute));
  }

  if (namespace === "" && CSS_URL_ATTRIBUTES.has(localName.toLowerCase())) {
    cssValues.push(value);
  }
};

const collectAttribute = function collectAttribute(attribute, value, context) {
  if (attribute === "xmlns" || attribute.startsWith("xmlns:")) {
    return;
  }

  recordAttribute(attribute, value, attributeName(attribute, context), context);
};

export const collectAttributes = function collectAttributes(tag, namespaces, state) {
  const expandedAttributes = new Set();

  for (const [attribute, value] of tag.attributes) {
    collectAttribute(attribute, value, { tag, namespaces, expandedAttributes, state });
  }
};
