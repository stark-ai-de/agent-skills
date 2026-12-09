#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

import { decodeBase64 } from "./lib/drawio-base64.mjs";
import { validatePngBuffer } from "./lib/render-png.mjs";
import { extractModels, parseAttrs } from "./lib/drawio-models.mjs";
import { parseCells } from "./lib/drawio-cells.mjs";
import { inspectEdge } from "./lib/drawio-segment-clipping.mjs";

const SEMANTIC_ICON_TOKENS = new Set([
  "actor",
  "cloud",
  "collate",
  "cylinder",
  "cylinder3d",
  "database",
  "document",
  "ellipse",
  "folder",
  "hexagon",
  "note",
  "parallelogram",
  "process",
  "rhombus",
  "tape",
  "triangle",
  "umlactor",
]);

const NON_ICON_MXGRAPH_STENCILS =
  /(?<prefix>^|[._])(?<shape>container|group|label|line|partialrectangle|rect|rectangle|swimlane|table)(?<suffix>[._]|$)/u;

const ICON_WRAPPER_SELECTORS = new Map([
  ["mxgraph.aws4.resourceicon", "resIcon"],
  ["mxgraph.kubernetes.icon2", "prIcon"],
]);

const SPLIT_SVG_DATA_URI_RE = /(?:^|;)image=data:image\/svg\+xml;base64,/iu;
const MAX_EMBEDDED_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_EMBEDDED_PNG_DIMENSION = 32_768;
const MAX_EMBEDDED_PNG_DECODED_BYTES = 64 * 1024 * 1024;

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

const SVG_PAINT_SERVERS = new Set(["lineargradient", "pattern", "radialgradient"]);

const SVG_RENDERED_ELEMENTS = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
]);

const SVG_DIMENSIONS = new Map([
  ["rect", ["width", "height"]],
  ["circle", ["r"]],
  ["ellipse", ["rx", "ry"]],
]);

const decodeEmbeddedImage = function decodeEmbeddedImage(source) {
  const match = source.match(
    /^data:image\/(?<format>svg\+xml|png)(?<base64>;base64)?,(?<payload>.+)$/isu,
  );

  if (!match) {
    return null;
  }

  const mediaType = match[1].toLowerCase();
  const { payload } = match.groups;
  let data = null;

  try {
    if (match[2]) {
      data = decodeBase64(payload);
    } else if (/%[0-9A-Fa-f]{2}/u.test(payload)) {
      const chunks = payload.match(/%[0-9A-Fa-f]{2}|[^%]+|%/gu);

      data = Buffer.concat(
        chunks.map((chunk) =>
          chunk.startsWith("%") && chunk.length === 3
            ? Buffer.from([Number.parseInt(chunk.slice(1), 16)])
            : Buffer.from(chunk, "utf-8"),
        ),
      );
    } else if (mediaType === "svg+xml" && payload.trimStart().startsWith("<")) {
      data = Buffer.from(payload, "utf-8");
    } else {
      data = decodeBase64(payload);
    }
  } catch {
    return null;
  }

  return data && data.length > 0 && data.length <= MAX_EMBEDDED_IMAGE_BYTES
    ? { mediaType, data }
    : null;
};

const svgLocalName = function svgLocalName(name = "") {
  return name.split(":").at(-1).toLowerCase();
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

const parseSvgTree = function parseSvgTree(text) {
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

    if (token.startsWith("/")) {
      const name = token.slice(1).trim();

      if (stack.length === 1 || stack.at(-1).name !== name) {
        return null;
      }

      stack.pop();
    } else {
      const selfClosing = token.endsWith("/");
      const body = selfClosing ? token.slice(0, -1).trim() : token;
      const match = body.match(/^(?<tag>[^\s/>]+)(?<attributes>[\s\S]*)$/u);

      if (!match) {
        return null;
      }

      const node = {
        name: match[1],
        attrs: parseAttrs(match[2]),
        children: [],
        text: "",
      };

      stack.at(-1).children.push(node);

      if (!selfClosing) {
        stack.push(node);
      }
    }

    cursor = close + 1;
  }

  if (stack.length !== 1 || document.children.length !== 1 || document.text.trim()) {
    return null;
  }

  return document.children[0];
};

const svgNumber = function svgNumber(value, fallback = 0) {
  const match = String(value ?? "").match(
    /^\s*(?<dimension>[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?:[A-Za-z%]+)?\s*$/u,
  );

  const number = match ? Number(match[1]) : fallback;

  return Number.isFinite(number) ? number : fallback;
};

const svgStyle = function svgStyle(node, inherited = null) {
  const style = {
    ...(inherited || {
      color: "black",
      fill: "black",
      "fill-opacity": "1",
      "font-size": "16",
      opacity: "1",
      stroke: "none",
      "stroke-linecap": "butt",
      "stroke-opacity": "1",
      "stroke-width": "1",
      visibility: "visible",
    }),
  };

  const inline = {};

  for (const token of String(node.attrs.style || "").split(";")) {
    const [key, ...rest] = token.split(":");

    if (rest.length) {
      inline[key.trim().toLowerCase()] = rest.join(":").trim();
    }
  }

  for (const key of Object.keys(style)) {
    const value = inline[key] || node.attrs[key];

    if (!value || String(value).toLowerCase() === "inherit") {
      continue;
    }

    const literal = String(value).trim();
    style[key] =
      ["fill", "stroke"].includes(key) && /^url\(/iu.test(literal)
        ? literal
        : literal.toLowerCase();
  }

  style.display = String(inline.display || node.attrs.display || "").toLowerCase();

  return style;
};

const svgZeroOpacity = function svgZeroOpacity(value) {
  const literal = String(value || "")
    .trim()
    .toLowerCase();

  const number = Number(literal.replace(/%$/u, ""));

  return Number.isFinite(number) && number / (literal.endsWith("%") ? 100 : 1) <= 0;
};

const svgColorVisible = function svgColorVisible(value, paintServers) {
  const raw = String(value || "").trim();
  const localPaint = raw.match(/^url\(\s*(?<quote>['"]?)#(?<paint>[^'")]+)\k<quote>\s*\)$/iu);

  if (localPaint) {
    let fragment;

    try {
      fragment = decodeURIComponent(localPaint[2]);
    } catch {
      return false;
    }

    const server = paintServers.get(fragment);

    return Boolean(server && SVG_PAINT_SERVERS.has(svgLocalName(server.name)));
  }

  const literal = raw.replaceAll(/\s+/gu, "").toLowerCase();

  if (["", "none", "transparent"].includes(literal)) {
    return false;
  }

  if (/^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/u.test(literal)) {
    return !/^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/u.test(literal);
  }

  const alpha = literal.match(/^(?:rgba|hsla)\(.*,(?<alpha>[^,)]*)\)$/u);

  return !(alpha && svgZeroOpacity(alpha[1]));
};

const svgPaintVisible = function svgPaintVisible(
  style,
  paintServers,
  { fill = true, stroke = true } = {},
) {
  const fillColor = style.fill === "currentcolor" ? style.color : style.fill;
  const strokeColor = style.stroke === "currentcolor" ? style.color : style.stroke;

  return (
    (fill && svgColorVisible(fillColor, paintServers) && !svgZeroOpacity(style["fill-opacity"])) ||
    (stroke &&
      svgColorVisible(strokeColor, paintServers) &&
      !svgZeroOpacity(style["stroke-opacity"]) &&
      svgNumber(style["stroke-width"], 1) > 0)
  );
};

const svgPointPairs = function svgPointPairs(value) {
  const numbers = [
    ...String(value || "").matchAll(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?/gu),
  ].map((match) => Number(match[0]));

  if (numbers.length % 2 || numbers.some((number) => !Number.isFinite(number))) {
    return [];
  }

  return Array.from({ length: numbers.length / 2 }, (_, index) => [
    numbers[index * 2],
    numbers[index * 2 + 1],
  ]);
};

const svgPointsHaveArea = function svgPointsHaveArea(points) {
  if (!points.length) {
    return false;
  }

  const [origin] = points;

  const direction = points
    .slice(1)
    .find((point) => point[0] !== origin[0] || point[1] !== origin[1]);

  if (!direction) {
    return false;
  }

  const first = [direction[0] - origin[0], direction[1] - origin[1]];

  return points
    .slice(1)
    .some((point) => first[0] * (point[1] - origin[1]) !== first[1] * (point[0] - origin[0]));
};

const SVG_PATH_ARITY = new Map([
  ["m", 2],
  ["l", 2],
  ["h", 1],
  ["v", 1],
  ["c", 6],
  ["s", 4],
  ["q", 4],
  ["t", 2],
  ["a", 7],
]);

const SVG_PATH_COMMAND = /^[MmZzLlHhVvCcSsQqTtAa]$/u;

const svgPathGeometry = function svgPathGeometry(value) {
  const data = String(value || "").trim();

  if (!data) {
    return [false, false, false];
  }

  const numberPattern = /[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?/uy;
  const arcFlagPattern = /[01]/uy;
  let index = 0;
  let command = null;
  let relative = false;
  let sawCommand = false;
  let drewSegment = false;
  let drewZeroLengthSegment = false;
  let fillable = false;
  let current = [0, 0];
  let subpathStart = null;
  let fillDirection = null;

  const recordFillPoint = (candidate) => {
    if (!subpathStart || (candidate[0] === subpathStart[0] && candidate[1] === subpathStart[1])) {
      return;
    }

    if (!fillDirection) {
      fillDirection = [...candidate];

      return;
    }

    const first = [fillDirection[0] - subpathStart[0], fillDirection[1] - subpathStart[1]];
    const next = [candidate[0] - subpathStart[0], candidate[1] - subpathStart[1]];

    if (first[0] * next[1] !== first[1] * next[0]) {
      fillable = true;
    }
  };

  const recordCurve = (curveCommand, numbers, point, differs) => {
    const points = [point(numbers[0], numbers[1]), point(numbers[2], numbers[3])];

    if (curveCommand === "c") {
      points.push(point(numbers[4], numbers[5]));
    }

    const hasExtent = points.some(differs);
    drewSegment ||= hasExtent;
    drewZeroLengthSegment ||= !hasExtent;

    for (const candidate of points) {
      recordFillPoint(candidate);
    }

    current = points.at(-1);
  };

  const skipWhitespace = () => {
    while (index < data.length && /\s/u.test(data[index])) {
      index += 1;
    }
  };

  const consumeSeparator = (allowComma) => {
    skipWhitespace();

    if (data[index] === ",") {
      if (!allowComma) {
        return false;
      }

      index += 1;
      skipWhitespace();
    }

    return true;
  };

  const consumeParameters = (parameterCount, groupCount) => {
    const numbers = [];

    for (let parameter = 0; parameter < parameterCount; parameter += 1) {
      if (!consumeSeparator(parameter + groupCount > 0)) {
        return null;
      }

      const pattern =
        command === "a" && [3, 4].includes(parameter) ? arcFlagPattern : numberPattern;

      pattern.lastIndex = index;
      const match = pattern.exec(data);
      const number = Number(match?.[0]);

      if (!Number.isFinite(number)) {
        return null;
      }

      numbers.push(number);
      index = pattern.lastIndex;
    }

    return numbers;
  };

  while (index < data.length) {
    skipWhitespace();

    if (index >= data.length) {
      break;
    }

    if (SVG_PATH_COMMAND.test(data[index])) {
      const rawCommand = data[index];
      command = rawCommand.toLowerCase();
      relative = rawCommand === rawCommand.toLowerCase();

      if (!sawCommand && command !== "m") {
        return [false, false, false];
      }

      sawCommand = true;
      index += 1;

      if (command === "z" && subpathStart) {
        drewSegment ||= current[0] !== subpathStart[0] || current[1] !== subpathStart[1];
        current = [...subpathStart];
      }

      if (command === "z") {
        command = null;
        continue;
      }
    } else if (!command) {
      return [false, false, false];
    }

    const parameterCount = SVG_PATH_ARITY.get(command);

    if (!parameterCount) {
      return [false, false, false];
    }

    let groupCount = 0;

    while (true) {
      const numbers = consumeParameters(parameterCount, groupCount);

      if (!numbers || (command === "a" && numbers.slice(0, 2).some((number) => number < 0))) {
        return [false, false, false];
      }

      const origin = [...current];
      const relativeCoordinates = relative;
      const point = (x, y) => (relativeCoordinates ? [origin[0] + x, origin[1] + y] : [x, y]);
      const differs = (candidate) => candidate[0] !== origin[0] || candidate[1] !== origin[1];

      let endpoint;

      if (command === "m" && groupCount === 0) {
        current = point(numbers[0], numbers[1]);
        subpathStart = [...current];
        fillDirection = null;
      } else if (["m", "l", "t"].includes(command)) {
        endpoint = point(numbers[0], numbers[1]);
      } else if (command === "h") {
        endpoint = [relative ? origin[0] + numbers[0] : numbers[0], origin[1]];
      } else if (command === "v") {
        endpoint = relative ? [origin[0], origin[1] + numbers[0]] : [origin[0], numbers[0]];
      } else if (["c", "s", "q"].includes(command)) {
        recordCurve(command, numbers, point, differs);
      } else if (command === "a") {
        endpoint = point(numbers[5], numbers[6]);

        fillable ||= numbers[0] > 0 && numbers[1] > 0 && differs(endpoint);
      }

      if (endpoint) {
        drewSegment ||= differs(endpoint);
        drewZeroLengthSegment ||= !differs(endpoint);
        recordFillPoint(endpoint);
        current = endpoint;
      }

      groupCount += 1;

      skipWhitespace();

      if (index >= data.length) {
        return [drewSegment, fillable, drewZeroLengthSegment];
      }

      if (SVG_PATH_COMMAND.test(data[index])) {
        break;
      }
    }
  }

  return [sawCommand && drewSegment, sawCommand && fillable, sawCommand && drewZeroLengthSegment];
};

const svgText = function svgText(node) {
  return `${node.text}${node.children.map(svgText).join("")}`;
};

const svgHasRenderableGraphic = function svgHasRenderableGraphic(root) {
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
  const paintVisible = (style, options) => svgPaintVisible(style, byId, options);

  const visit = (node, inherited = null, resolving = new Set(), referenced = false) => {
    const name = svgLocalName(node.name);
    const style = svgStyle(node, inherited);

    if (
      style.display === "none" ||
      ["hidden", "collapse"].includes(style.visibility) ||
      svgZeroOpacity(style.opacity)
    ) {
      return false;
    }

    if (SVG_NON_RENDERING.has(name) && !(referenced && name === "symbol")) {
      return false;
    }

    if (name === "use") {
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
    }

    if (name === "path") {
      const [hasSegment, hasFillArea, hasZeroLengthSegment] = svgPathGeometry(node.attrs.d);

      if (hasSegment) {
        return paintVisible(style, { fill: hasFillArea, stroke: true });
      }

      if (hasZeroLengthSegment && ["round", "square"].includes(style["stroke-linecap"])) {
        return paintVisible(style, { fill: false, stroke: true });
      }
    }

    const dimensions = SVG_DIMENSIONS.get(name);

    if (dimensions?.every((attribute) => svgNumber(node.attrs[attribute]) > 0)) {
      return paintVisible(style);
    }

    if (name === "line") {
      const start = [svgNumber(node.attrs.x1), svgNumber(node.attrs.y1)];
      const end = [svgNumber(node.attrs.x2), svgNumber(node.attrs.y2)];

      if (start[0] !== end[0] || start[1] !== end[1]) {
        return paintVisible(style, { fill: false });
      }
    } else if (["polyline", "polygon"].includes(name)) {
      const points = svgPointPairs(node.attrs.points);
      const distinct = new Set(points.map((point) => point.join(","))).size;

      if (distinct >= 2) {
        return paintVisible(style, { fill: svgPointsHaveArea(points), stroke: true });
      }
    } else if (name === "text" && svgText(node).trim() && svgNumber(style["font-size"], 16) > 0) {
      return paintVisible(style);
    }

    if (SVG_RENDERED_ELEMENTS.has(name)) {
      return false;
    }

    return node.children.some((child) => visit(child, style, resolving));
  };

  return visit(root);
};

const isValidEmbeddedImage = function isValidEmbeddedImage(source) {
  const decoded = decodeEmbeddedImage(source);

  if (!decoded) {
    return false;
  }

  const { mediaType, data } = decoded;

  if (mediaType !== "svg+xml") {
    return validatePngBuffer(data, {
      maxDimension: MAX_EMBEDDED_PNG_DIMENSION,
      maxDecodedBytes: MAX_EMBEDDED_PNG_DECODED_BYTES,
    });
  }

  let text;

  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^\uFEFF/u, "");
  } catch {
    return false;
  }

  const root = parseSvgTree(text);

  if (!root || svgLocalName(root.name) !== "svg") {
    return false;
  }

  const namespace = root.attrs.xmlns;

  const viewBox = String(root.attrs.viewBox || root.attrs.viewbox || "")
    .trim()
    .split(/[\s,]+/u)
    .map(Number);

  const hasBounds =
    (viewBox.length === 4 &&
      viewBox.every(Number.isFinite) &&
      viewBox.slice(2).every((dimension) => dimension > 0)) ||
    (svgNumber(root.attrs.width) > 0 && svgNumber(root.attrs.height) > 0);

  return (
    (!namespace || namespace === "http://www.w3.org/2000/svg") &&
    hasBounds &&
    svgHasRenderableGraphic(root)
  );
};

const USAGE = "Usage: node scripts/validate-drawio-diagram-rules.mjs path/to/file.drawio";

const isIconLike = function isIconLike(cell) {
  if (cell.attrs.vertex !== "1") {
    return false;
  }

  const rawStyle = cell.attrs.style || "";

  const flags = new Set(
    rawStyle
      .split(";")
      .filter((token) => token && !token.includes("="))
      .map((token) => token.toLowerCase()),
  );

  const styleName = (cell.style.shape || "").toLowerCase();
  flags.add(styleName);

  if (flags.has("image")) {
    return !SPLIT_SVG_DATA_URI_RE.test(rawStyle) && isValidEmbeddedImage(cell.style.image || "");
  }

  if ([...flags].some((flag) => SEMANTIC_ICON_TOKENS.has(flag))) {
    return true;
  }

  if (!styleName.startsWith("mxgraph.")) {
    return false;
  }

  const selector = ICON_WRAPPER_SELECTORS.get(styleName);

  return selector ? Boolean(cell.style[selector]) : !NON_ICON_MXGRAPH_STENCILS.test(styleName);
};

const isImageCell = function isImageCell(cell) {
  const styleName = (cell.style.shape || "").toLowerCase();

  if (styleName === "image") {
    return true;
  }

  return (cell.attrs.style || "")
    .split(";")
    .some((token) => token.trim().toLowerCase() === "image");
};

const hasComponentIcon = function hasComponentIcon(component, cells) {
  if (isIconLike(component)) {
    return true;
  }

  const componentId = component.attrs.id;

  return cells.some(
    (cell) =>
      componentId &&
      cell.attrs.parent === componentId &&
      cell.style.dataRole === "icon" &&
      isIconLike(cell),
  );
};

const isDecorativeEdge = function isDecorativeEdge(cell) {
  const id = cell.attrs.id || "";
  const value = (cell.attrs.value || "").toLowerCase();
  const role = (cell.style.dataRole || cell.style.semantic || "").toLowerCase();

  return (
    ["decorative-", "legend-"].some((prefix) => id.startsWith(prefix)) ||
    ["decorative", "legend", "false"].includes(role) ||
    ["decorative", "legend"].some((marker) => value.includes(marker))
  );
};

const cellRef = function cellRef(page, id) {
  return `${page.name}:${id || "?"}`;
};

const validatePage = function validatePage(page) {
  const cells = parseCells(page.xml);
  const byId = new Map(cells.filter((cell) => cell.attrs.id).map((cell) => [cell.attrs.id, cell]));
  const errors = [];
  const warnings = [];

  for (const cell of cells) {
    const id = cell.attrs.id || "?";

    if (cell.attrs.edge === "1" && (!cell.attrs.source || !cell.attrs.target)) {
      if (!isDecorativeEdge(cell)) {
        errors.push(
          `ERROR [${cellRef(page, id)}] edge must reference source and target vertex ids; floating mxPoint-only edges are not allowed in generated diagrams unless marked decorative or legend`,
        );
      }

      continue;
    }

    if (cell.attrs.edge === "1") {
      const { invalidPorts, incomplete, crossing } = inspectEdge(cell, cells, byId);

      for (const [role, portId] of invalidPorts) {
        errors.push(
          `ERROR [${cellRef(page, id)}] ${role}=${JSON.stringify(portId)} must reference a vertex`,
        );
      }

      if (incomplete) {
        continue;
      }

      if (crossing) {
        warnings.push(
          `WARN  [${cellRef(page, id)}] probable connector route crosses ${crossing.attrs.id}; use side ports, branch waypoints between elements, or relayout so arrows do not overlap text boxes`,
        );
      }
    }

    if (cell.attrs.vertex === "1" && isImageCell(cell)) {
      if (SPLIT_SVG_DATA_URI_RE.test(cell.attrs.style || "")) {
        warnings.push(
          `WARN  [${cellRef(page, id)}] SVG data URI uses a ;base64 style delimiter; use percent-encoded SVG or draw.io's marker-less base64 form so the icon is not truncated`,
        );
      }

      const hasFixedAspect = ["aspect=fixed", "imageAspect=1", "dataRole=decorative-image"].some(
        (marker) => (cell.attrs.style || "").includes(marker),
      );

      if (!hasFixedAspect) {
        errors.push(
          `ERROR [${cellRef(page, id)}] image/logo missing aspect=fixed or imageAspect=1; logos must preserve their original aspect ratio`,
        );
      }
    }

    if (
      cell.attrs.vertex === "1" &&
      cell.style.dataRole === "component" &&
      !hasComponentIcon(cell, cells)
    ) {
      warnings.push(
        `WARN  [${cellRef(page, id)}] component has no icon/logo; use an icon-like native/service shape or add a dataRole=icon child`,
      );
    }
  }

  return { errors, warnings };
};

const main = function main() {
  const [input] = process.argv.slice(2);

  if (!input || ["--help", "-h"].includes(input)) {
    console.error(USAGE);
    process.exit(input ? 0 : 2);
  }

  const inputPath = path.resolve(input);
  let pages;

  try {
    const xml = fs.readFileSync(inputPath, "utf-8");
    pages = extractModels(xml);
  } catch (error) {
    console.error(`FATAL: cannot read or parse ${inputPath}: ${error.message}`);
    process.exit(2);
  }

  const results = pages.map(validatePage);
  const errors = results.flatMap((result) => result.errors);
  const warnings = results.flatMap((result) => result.warnings);

  for (const line of [...errors, ...warnings]) {
    console.log(line);
  }

  console.log(
    `${inputPath}: ${errors.length} diagram rule error(s), ${warnings.length} warning(s)`,
  );
  process.exit(errors.length ? 1 : 0);
};

main();
