import { svgZeroOpacity } from "./embedded-svg-paint.mjs";
import { parseAttrs } from "./drawio-models.mjs";

export const svgText = function svgText(node) {
  return `${node.text}${node.children.map(svgText).join("")}`;
};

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

const advanceSvgMarkup = (text, open, stack) => {
  for (const [prefix, suffix] of [
    ["<!--", "-->"],
    ["<?", "?>"],
  ]) {
    if (text.startsWith(prefix, open)) {
      const close = text.indexOf(suffix, open + prefix.length);

      return close === -1 ? -1 : close + suffix.length;
    }
  }

  if (text.startsWith("<!", open)) {
    return -1;
  }

  const close = svgTagEnd(text, open + 1);

  if (close === -1 || !applySvgToken(text.slice(open + 1, close).trim(), stack)) {
    return -1;
  }

  return close + 1;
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

    cursor = advanceSvgMarkup(text, open, stack);

    if (cursor === -1) {
      return null;
    }
  }

  if (stack.length !== 1 || document.children.length !== 1 || document.text.trim()) {
    return null;
  }

  return document.children[0];
};

export const visitSvgReference = (node, { byId, resolving, style }, visit) => {
  const href = node.attrs.href || node.attrs["xlink:href"] || "";
  let fragment = "";

  try {
    fragment = href.startsWith("#") ? decodeURIComponent(href.slice(1)) : "";
  } catch {
    return false;
  }

  if (!fragment || resolving.has(fragment) || !byId.has(fragment)) {
    return false;
  }

  return visit(byId.get(fragment), style, new Set([...resolving, fragment]), true);
};

export const indexSvgIds = (root) => {
  const byId = new Map();

  const index = (node) => {
    if (node.attrs.id) {
      byId.set(node.attrs.id, node);
    }

    for (const child of node.children) {
      index(child);
    }
  };

  index(root);

  return byId;
};

const SVG_NON_RENDERING = new Set([
  "defs",
  "desc",
  "metadata",
  "title",
  "style",
  "script",
  "foreignobject",
  "clippath",
  "mask",
  "pattern",
  "symbol",
]);

export const svgNodeIsHidden = (name, style, referenced) =>
  style.display === "none" ||
  ["hidden", "collapse"].includes(style.visibility) ||
  svgZeroOpacity(style.opacity) ||
  (SVG_NON_RENDERING.has(name) && !(referenced && name === "symbol"));
