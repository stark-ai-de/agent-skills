import { parseAttrs } from "./drawio-models.mjs";

export const parseCellNumber = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const result = Number(value);

  return Number.isFinite(result) ? result : null;
};

const styleMap = (style) => {
  const map = {};

  for (const token of style.split(";")) {
    if (!token.includes("=")) {
      continue;
    }

    const [key, ...rest] = token.split("=");

    map[key] = rest.join("=");
  }

  return map;
};

const pointTag = /<mxPoint\b(?<attributes>[^>]*?)\/?>/gu;

const appendPoints = (points, body) => {
  for (const { groups } of body.matchAll(pointTag)) {
    const attrs = parseAttrs(groups.attributes);
    const x = parseCellNumber(attrs.x);
    const y = parseCellNumber(attrs.y);

    if (x !== null && y !== null) {
      points.push({ x, y });
    }
  }
};

const parseWaypoints = (body) => {
  const points = [];
  const arrayTag = /<Array\b(?<attributes>[^>]*)>(?<contents>[\s\S]*?)<\/Array>/gu;

  for (const { groups } of body.matchAll(arrayTag)) {
    const { attributes, contents } = groups;
    const attrs = parseAttrs(attributes);

    if (attrs.as === "points") {
      appendPoints(points, contents);
    }
  }

  return points;
};

const parseGeometryOffset = (body) => {
  for (const { groups } of body.matchAll(pointTag)) {
    const attrs = parseAttrs(groups.attributes);

    if (attrs.as === "offset") {
      return { x: parseCellNumber(attrs.x) || 0, y: parseCellNumber(attrs.y) || 0 };
    }
  }

  return { x: 0, y: 0 };
};

const parseCell = ({ attributes, contents = "" }) => {
  const attrs = parseAttrs(attributes);
  const body = contents;
  const geometry = /<mxGeometry\b(?<attributes>[^>]*)>/u.exec(body);

  return {
    attrs,
    body,
    geo: geometry ? parseAttrs(geometry.groups.attributes) : {},
    offset: parseGeometryOffset(body),
    points: parseWaypoints(body),
    style: styleMap(attrs.style || ""),
  };
};

export const parseCells = (xml) => {
  const cellTag = /<mxCell\b(?<attributes>[^>]*?)(?:\/>|>(?<contents>[\s\S]*?)<\/mxCell>)/gu;

  return Array.from(xml.matchAll(cellTag), ({ groups }) => parseCell(groups));
};
