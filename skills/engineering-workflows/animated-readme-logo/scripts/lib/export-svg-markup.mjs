import { fail } from "./export-errors.mjs";
import { decodeXmlEntities } from "./export-svg-entities.mjs";
import { XML_WHITESPACE_RE } from "./export-svg-tags.mjs";

export const collectText = function collectText(text, state) {
  const { stack, label, code } = state;
  const decodedText = decodeXmlEntities(text, label, code);

  if (text.includes("]]>") && stack.length > 0) {
    fail(code, `${label} contains a CDATA terminator outside CDATA`);
  }

  if (stack.at(-1)?.localName === "style") {
    stack.at(-1).styleText += decodedText;
  }

  if (stack.length === 0 && !XML_WHITESPACE_RE.test(text)) {
    fail(code, `${label} contains text outside its SVG root`);
  }
};

const commentEnd = function commentEnd(svg, opening, { label, code }) {
  const end = svg.indexOf("-->", opening + 4);
  const content = end === -1 ? "" : svg.slice(opening + 4, end);

  if (end === -1 || content.includes("--") || content.endsWith("-")) {
    fail(code, `${label} contains a malformed XML comment`);
  }

  return end + 3;
};

const cdataEnd = function cdataEnd(svg, opening, { stack, label, code }) {
  if (stack.length === 0) {
    fail(code, `${label} contains CDATA outside its SVG root`);
  }

  const end = svg.indexOf("]]>", opening + 9);

  if (end === -1) {
    fail(code, `${label} contains unterminated CDATA`);
  }

  if (stack.at(-1)?.localName === "style") {
    stack.at(-1).styleText += svg.slice(opening + 9, end);
  }

  return end + 3;
};

const declarationEnd = function declarationEnd(svg, opening, state) {
  const { label, code } = state;
  const end = svg.indexOf("?>", opening + 2);
  const declaration = end === -1 ? "" : svg.slice(opening, end + 2);

  if (
    end === -1 ||
    state.sawXmlDeclaration ||
    state.root !== null ||
    opening !== 0 ||
    !/^<\?xml[\t\n\r ]+version=(?:"1\.[01]"|'1\.[01]')(?:[\t\n\r ]+encoding=(?:"[Uu][Tt][Ff]-8"|'[Uu][Tt][Ff]-8'))?(?:[\t\n\r ]+standalone=(?:"(?:yes|no)"|'(?:yes|no)'))?[\t\n\r ]*\?>$/u.test(
      declaration,
    )
  ) {
    fail(code, `${label} contains an unsupported processing instruction`);
  }

  state.sawXmlDeclaration = true;

  return end + 2;
};

export const consumeSpecialMarkup = function consumeSpecialMarkup(svg, opening, state) {
  if (svg.startsWith("<!--", opening)) {
    return commentEnd(svg, opening, state);
  }

  if (svg.startsWith("<![CDATA[", opening)) {
    return cdataEnd(svg, opening, state);
  }

  if (svg.startsWith("<?", opening)) {
    return declarationEnd(svg, opening, state);
  }

  if (svg.startsWith("<!", opening)) {
    fail(state.code, `${state.label} contains unsupported XML content`);
  }

  return -1;
};
