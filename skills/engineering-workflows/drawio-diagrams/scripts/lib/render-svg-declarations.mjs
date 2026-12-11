import { invalidArtifact } from "./render-artifact-file.mjs";

const XML_DECLARATION =
  /^<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(?:"1\.[0-9]+"|'1\.[0-9]+')(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(?:"[Uu][Tt][Ff]-8"|'[Uu][Tt][Ff]-8'))?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\r\n]*\?>$/u;

const DRAWIO_SVG_DOCTYPE =
  '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';

const readComment = function readComment(text, open) {
  const end = text.indexOf("-->", open + 4);
  const comment = end === -1 ? "" : text.slice(open + 4, end);

  if (end === -1 || comment.includes("--") || comment.endsWith("-")) {
    invalidArtifact("SVG", "malformed XML comment");
  }

  return end + 3;
};

const readCdata = function readCdata(text, open, state, onText) {
  if (state.stack.length === 0) {
    invalidArtifact("SVG", "CDATA appears outside the root element");
  }

  const end = text.indexOf("]]>", open + 9);

  if (end === -1) {
    invalidArtifact("SVG", "unterminated CDATA section");
  }

  if (onText) {
    onText({ text: text.slice(open + 9, end), parentName: state.stack.at(-1) });
  }

  return end + 3;
};

const readDeclaration = function readDeclaration(text, open, state) {
  const end = text.indexOf("?>", open + 2);
  const declaration = end === -1 ? "" : text.slice(open, end + 2);

  if (
    end === -1 ||
    open !== 0 ||
    state.rootSeen ||
    state.declarationSeen ||
    !XML_DECLARATION.test(declaration)
  ) {
    invalidArtifact("SVG", "invalid XML declaration or processing instruction");
  }

  state.declarationSeen = true;

  return end + 2;
};

const readDoctype = function readDoctype(text, open, state) {
  if (state.rootSeen || state.doctypeSeen || !text.startsWith(DRAWIO_SVG_DOCTYPE, open)) {
    invalidArtifact("SVG", "unsupported or misplaced DOCTYPE");
  }

  state.doctypeSeen = true;

  return open + DRAWIO_SVG_DOCTYPE.length;
};

export const readXmlDeclaration = function readXmlDeclaration(text, open, state, onText) {
  if (text.startsWith("<!--", open)) {
    return readComment(text, open);
  }

  if (text.startsWith("<![CDATA[", open)) {
    return readCdata(text, open, state, onText);
  }

  if (text.startsWith("<?", open)) {
    return readDeclaration(text, open, state);
  }

  if (text.startsWith("<!DOCTYPE", open)) {
    return readDoctype(text, open, state);
  }

  if (text.startsWith("<!", open)) {
    invalidArtifact("SVG", "unsupported XML declaration");
  }

  return null;
};
