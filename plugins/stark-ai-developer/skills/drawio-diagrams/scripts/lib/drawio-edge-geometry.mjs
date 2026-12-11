import { parseCellNumber } from "./drawio-cells.mjs";

const bbox = function bbox(cell) {
  const x = parseCellNumber(cell.geo.x);
  const y = parseCellNumber(cell.geo.y);
  const width = parseCellNumber(cell.geo.width);
  const height = parseCellNumber(cell.geo.height);

  if ([x, y, width, height].some((v) => v === null)) {
    return null;
  }

  return { x, y, width, height };
};

const center = function center(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const offsetBox = function offsetBox(cell, box, parentBox) {
  if (!parentBox) {
    return box;
  }

  if (cell.geo.relative === "1") {
    return {
      ...box,
      x: parentBox.x + box.x * parentBox.width + cell.offset.x,
      y: parentBox.y + box.y * parentBox.height + cell.offset.y,
    };
  }

  return { ...box, x: parentBox.x + box.x, y: parentBox.y + box.y };
};

const geometryParent = function geometryParent(cell, byId) {
  const parent = byId.get(cell.attrs.parent || "");

  if (!parent || ["0", "1"].includes(parent.attrs.id)) {
    return null;
  }

  return parent;
};

const INITIAL_ANCESTRY = { seen: new Set(), depth: 0 };

export const absoluteBbox = function absoluteBbox(cell, byId, { seen, depth } = INITIAL_ANCESTRY) {
  const box = bbox(cell);

  if (!box) {
    return null;
  }

  const id = cell.attrs.id || "";

  if (depth >= 20 || seen.has(id)) {
    return box;
  }

  const parent = geometryParent(cell, byId);

  if (!parent) {
    return box;
  }

  const nextSeen = new Set(seen);

  if (id) {
    nextSeen.add(id);
  }

  const parentBox = absoluteBbox(parent, byId, { seen: nextSeen, depth: depth + 1 });

  return offsetBox(cell, box, parentBox);
};

const portPoint = function portPoint(box, style, prefix) {
  const x = parseCellNumber(style[`${prefix}X`]);
  const y = parseCellNumber(style[`${prefix}Y`]);

  if (x === null || y === null) {
    return center(box);
  }

  return {
    x: box.x + box.width * x,
    y: box.y + box.height * y,
  };
};

const edgeParentOrigin = function edgeParentOrigin(edge, byId) {
  const parent = geometryParent(edge, byId);

  if (!parent) {
    return { x: 0, y: 0 };
  }

  const parentBox = absoluteBbox(parent, byId);

  return parentBox ? { x: parentBox.x, y: parentBox.y } : { x: 0, y: 0 };
};

export const routePoints = function routePoints(
  edge,
  { sourceBox, targetBox, sourceUsesPort, targetUsesPort },
  byId,
) {
  const start = sourceUsesPort ? center(sourceBox) : portPoint(sourceBox, edge.style, "exit");
  const end = targetUsesPort ? center(targetBox) : portPoint(targetBox, edge.style, "entry");
  const origin = edgeParentOrigin(edge, byId);

  const points = edge.points.map((point) => ({
    x: point.x + origin.x,
    y: point.y + origin.y,
  }));

  return [start, ...points, end];
};
