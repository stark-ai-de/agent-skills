import { isDecorativeEdge } from "./diagram-icon-rules.mjs";
import { absoluteBbox, routePoints } from "./drawio-edge-geometry.mjs";

const clipInterval = function clipInterval(interval, direction, distance) {
  if (direction === 0) {
    return !(distance < 0);
  }

  const fraction = distance / direction;

  if (direction < 0 && fraction > interval.entry) {
    interval.entry = fraction;
  }

  if (direction > 0 && fraction < interval.exit) {
    interval.exit = fraction;
  }

  return interval.entry <= interval.exit;
};

export const segmentIntersectsBox = function segmentIntersectsBox(a, b, box, padding = 0) {
  const interval = { entry: 0, exit: 1 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  for (const [direction, distance] of [
    [-dx, a.x - (box.x - padding)],
    [dx, box.x + box.width + padding - a.x],
    [-dy, a.y - (box.y - padding)],
    [dy, box.y + box.height + padding - a.y],
  ]) {
    if (!clipInterval(interval, direction, distance)) {
      return false;
    }
  }

  return true;
};

const isContainer = function isContainer(cell) {
  const isTextOrLabel = (cell.attrs.style || "").startsWith("text;") || cell.attrs.value;

  return (
    cell.style.container === "1" ||
    (cell.attrs.style || "").includes("swimlane") ||
    (cell.style.fillColor === "none" && !isTextOrLabel)
  );
};

const isObstacle = function isObstacle(cell) {
  if (cell.attrs.vertex !== "1" || isContainer(cell)) {
    return false;
  }

  if ((cell.attrs.style || "").startsWith("text;") || cell.attrs.value) {
    return true;
  }

  return cell.style.shape && cell.style.shape !== "image";
};

export const findRouteCrossing = function findRouteCrossing({ cells, byId, route, excludedIds }) {
  return cells.find((obstacle) => {
    const { id } = obstacle.attrs;

    if (!id || excludedIds.includes(id) || !isObstacle(obstacle)) {
      return false;
    }

    const box = absoluteBbox(obstacle, byId);

    return (
      box &&
      route.slice(1).some((point, index) => segmentIntersectsBox(route[index], point, box, 4))
    );
  });
};

const resolveEdgePort = function resolveEdgePort(cell, role, byId) {
  const id = cell.style[role] || "";

  return { id, port: id ? byId.get(id) : null };
};

export const inspectEdge = function inspectEdge(cell, cells, byId) {
  const { id: sourcePortId, port: sourcePort } = resolveEdgePort(cell, "sourcePort", byId);
  const { id: targetPortId, port: targetPort } = resolveEdgePort(cell, "targetPort", byId);

  const invalidPorts = [
    ["sourcePort", sourcePortId, sourcePort],
    ["targetPort", targetPortId, targetPort],
  ].filter(([, portId, port]) => portId && (!port || port.attrs.vertex !== "1"));

  const source = sourcePort || byId.get(cell.attrs.source);
  const target = targetPort || byId.get(cell.attrs.target);
  const sourceBox = source ? absoluteBbox(source, byId) : null;
  const targetBox = target ? absoluteBbox(target, byId) : null;

  if (![source, target, sourceBox, targetBox].every(Boolean)) {
    return { invalidPorts, incomplete: true, crossing: null };
  }

  const route = routePoints(
    cell,
    {
      sourceBox,
      targetBox,
      sourceUsesPort: Boolean(sourcePort),
      targetUsesPort: Boolean(targetPort),
    },
    byId,
  );

  const crossing = findRouteCrossing({
    cells,
    byId,
    route,
    excludedIds: [cell.attrs.source, cell.attrs.target, sourcePortId, targetPortId],
  });

  return { invalidPorts, incomplete: false, crossing };
};

export const checkEdge = (cell, { cells, byId, reference }, { errors, warnings }) => {
  if (!cell.attrs.source || !cell.attrs.target) {
    if (!isDecorativeEdge(cell)) {
      errors.push(
        `ERROR [${reference}] edge must reference source and target vertex ids; floating mxPoint-only edges are not allowed in generated diagrams unless marked decorative or legend`,
      );
    }

    return false;
  }

  const { invalidPorts, incomplete, crossing } = inspectEdge(cell, cells, byId);

  for (const [role, portId] of invalidPorts) {
    errors.push(
      `ERROR [${reference}] ${role}=${JSON.stringify(portId)} must reference a vertex`,
    );
  }

  if (incomplete) {
    return false;
  }

  if (crossing) {
    warnings.push(
      `WARN  [${reference}] probable connector route crosses ${crossing.attrs.id}; use side ports, branch waypoints between elements, or relayout so arrows do not overlap text boxes`,
    );
  }

  return true;
};
