import { svgPointPairs, svgPointsHaveArea } from "./embedded-svg-points.mjs";
import { svgLocalName, svgNumber, svgStyle, svgPaintVisible } from "./embedded-svg-paint.mjs";
import {
  indexSvgIds,
  parseSvgTree,
  svgNodeIsHidden,
  svgText,
  visitSvgReference,
} from "./embedded-svg-tree.mjs";
import { validatePngBuffer } from "./render-png.mjs";
import { decodeBase64 } from "./drawio-base64.mjs";

const MAX_EMBEDDED_IMAGE_BYTES = 2 * 1024 * 1024;

const percentBytes = (payload) => {
  const chunks = payload.match(/%[0-9A-Fa-f]{2}|[^%]+|%/gu);

  return Buffer.concat(
    chunks.map((chunk) =>
      chunk.startsWith("%") && chunk.length === 3
        ? Buffer.from([Number.parseInt(chunk.slice(1), 16)])
        : Buffer.from(chunk, "utf-8"),
    ),
  );
};

const decodePayload = (mediaType, payload, base64) => {
  if (base64) {
    return decodeBase64(payload);
  }

  if (/%[0-9A-Fa-f]{2}/u.test(payload)) {
    return percentBytes(payload);
  }

  if (mediaType === "svg+xml" && payload.trimStart().startsWith("<")) {
    return Buffer.from(payload, "utf-8");
  }

  return decodeBase64(payload);
};

export const decodeEmbeddedImage = function decodeEmbeddedImage(source) {
  const match = source.match(
    /^data:image\/(?<format>svg\+xml|png)(?<base64>;base64)?,(?<payload>.+)$/isu,
  );

  if (!match) {
    return null;
  }

  const mediaType = match.groups.format.toLowerCase();
  const { payload } = match.groups;
  let data = null;

  try {
    data = decodePayload(mediaType, payload, match.groups.base64);
  } catch {
    return null;
  }

  return data && data.length > 0 && data.length <= MAX_EMBEDDED_IMAGE_BYTES
    ? { mediaType, data }
    : null;
};

const MAX_EMBEDDED_PNG_DIMENSION = 32_768;
const MAX_EMBEDDED_PNG_DECODED_BYTES = 64 * 1024 * 1024;

const SVG_DIMENSIONS = new Map([
  ["rect", ["width", "height"]],
  ["circle", ["r"]],
  ["ellipse", ["rx", "ry"]],
]);

const paintSvgPath = (node, style, paintVisible, svgPathGeometry) => {
  const [hasSegment, hasFillArea, hasZeroLengthSegment] = svgPathGeometry(node.attrs.d);

  if (hasSegment) {
    return paintVisible(style, { fill: hasFillArea, stroke: true });
  }

  return hasZeroLengthSegment && ["round", "square"].includes(style["stroke-linecap"])
    ? paintVisible(style, { fill: false, stroke: true })
    : false;
};

const svgGraphicChecks = (paintVisible, svgPathGeometry) => {
  const checkPolygon = (node, style) => {
    const points = svgPointPairs(node.attrs.points);

    return (
      new Set(points.map((point) => point.join(","))).size >= 2 &&
      paintVisible(style, { fill: svgPointsHaveArea(points), stroke: true })
    );
  };

  return new Map([
    ...[...SVG_DIMENSIONS].map(([name, attributes]) => [
      name,
      (node, style) =>
        attributes.every((attribute) => svgNumber(node.attrs[attribute]) > 0) &&
        paintVisible(style),
    ]),
    ["path", (node, style) => paintSvgPath(node, style, paintVisible, svgPathGeometry)],
    [
      "line",
      (node, style) =>
        [
          ["x1", "x2"],
          ["y1", "y2"],
        ].some(([start, end]) => svgNumber(node.attrs[start]) !== svgNumber(node.attrs[end])) &&
        paintVisible(style, { fill: false }),
    ],
    ["polyline", checkPolygon],
    ["polygon", checkPolygon],
    [
      "text",
      (node, style) =>
        Boolean(svgText(node).trim()) &&
        svgNumber(style["font-size"], 16) > 0 &&
        paintVisible(style),
    ],
  ]);
};

const svgHasRenderableGraphic = function svgHasRenderableGraphic(root, svgPathGeometry) {
  const byId = indexSvgIds(root);
  const paintVisible = (style, options) => svgPaintVisible(style, byId, options);

  const graphicChecks = svgGraphicChecks(paintVisible, svgPathGeometry);

  const visit = (node, inherited = null, resolving = new Set(), referenced = false) => {
    const name = svgLocalName(node.name);
    const style = svgStyle(node, inherited);

    if (svgNodeIsHidden(name, style, referenced)) {
      return false;
    }

    if (name === "use") {
      return visitSvgReference(node, { byId, resolving, style }, visit);
    }

    const inspect = graphicChecks.get(name);

    if (inspect) {
      return inspect(node, style);
    }

    return node.children.some((child) => visit(child, style, resolving));
  };

  return visit(root);
};

const svgHasValidRoot = (attrs) => {
  const { xmlns } = attrs;

  if (![undefined, "", "http://www.w3.org/2000/svg"].includes(xmlns)) {
    return false;
  }

  const viewBox = String(attrs.viewBox || attrs.viewbox || "")
    .trim()
    .split(/[\s,]+/u)
    .map(Number);

  return (
    (viewBox.length === 4 &&
      viewBox.every(Number.isFinite) &&
      viewBox.slice(2).every((dimension) => dimension > 0)) ||
    (svgNumber(attrs.width) > 0 && svgNumber(attrs.height) > 0)
  );
};

export const isValidEmbeddedImage = function isValidEmbeddedImage(source, svgPathGeometry) {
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

  return svgHasValidRoot(root.attrs) && svgHasRenderableGraphic(root, svgPathGeometry);
};
