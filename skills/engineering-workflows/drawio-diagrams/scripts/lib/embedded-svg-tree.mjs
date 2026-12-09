import { parseAttrs } from "./drawio-models.mjs";

const svgTagEnd = function svgTagEnd(text, start) {
  let quote = "";

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (quote) {
      if (char === quote) {
        quote = "";
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ">") {
      return index;
    }
  }

  return -1;
};

const applySvgToken = (token, stack) => {
  if (token.startsWith("/")) {
    const name = token.slice(1).trim();

    if (stack.length === 1 || stack.at(-1).name !== name) {
      return false;
    }

    stack.pop();

    return true;
  }

  const selfClosing = token.endsWith("/");
  const body = selfClosing ? token.slice(0, -1).trim() : token;
  const match = body.match(/^(?<tag>[^\s/>]+)(?<attributes>[\s\S]*)$/u);

  if (!match) {
    return false;
  }

  const node = {
    name: match.groups.tag,
    attrs: parseAttrs(match.groups.attributes),
    children: [],
    text: "",
  };

  stack.at(-1).children.push(node);

  if (!selfClosing) {
    stack.push(node);
  }

  return true;
};

export const parseSvgTree = function parseSvgTree(text) {
  const document = { name: "#document", attrs: {}, children: [], text: "" };
  const stack = [document];
  let cursor = 0;

  while (cursor < text.length) {
    const open = text.indexOf("<", cursor);

    if (open === -1) {
      stack.at(-1).text += text.slice(cursor);
      break;
    }

    stack.at(-1).text += text.slice(cursor, open);

    if (text.startsWith("<!--", open)) {
      const close = text.indexOf("-->", open + 4);

      if (close === -1) {
        return null;
      }

      cursor = close + 3;
      continue;
    }

    if (text.startsWith("<?", open)) {
      const close = text.indexOf("?>", open + 2);

      if (close === -1) {
        return null;
      }

      cursor = close + 2;
      continue;
    }

    if (text.startsWith("<!", open)) {
      return null;
    }

    const close = svgTagEnd(text, open + 1);

    if (close === -1) {
      return null;
    }

    const token = text.slice(open + 1, close).trim();

    if (!applySvgToken(token, stack)) {
      return null;
    }

    cursor = close + 1;
  }

  if (stack.length !== 1 || document.children.length !== 1 || document.text.trim()) {
    return null;
  }

  return document.children[0];
};
