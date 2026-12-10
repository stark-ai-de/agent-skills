import ELK from "elkjs/lib/elk.bundled.js";
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api.js";
import { edgeId, links, portRatio } from "../src/auto/ports.ts";
import { isStepId, steps } from "../src/auto/steps.ts";
import type { StepId } from "../src/auto/steps.ts";
import { midpoint } from "../src/auto/geometry.ts";
import type { DiagramLayout, Direction } from "../src/auto/geometry.ts";

const dimensions = (id: StepId) => {
  const { label } = steps[id];
  const lines = [label.de, label.en].flatMap((text) => text.split("\n"));
  const longest = Math.max(...lines.map((line) => line.length));
  const rows = Math.max(label.de.split("\n").length, label.en.split("\n").length);

  return { width: Math.max(148, 72 + longest * 8), height: Math.max(72, 32 + rows * 22) };
};

const layoutNode = (id: StepId, routes: typeof links, direction: Direction): ElkNode => {
  const { width, height } = dimensions(id);
  const outgoing = routes.filter(({ from }) => from === id);
  const vertical = direction === "DOWN";

  const ports = outgoing.map(({ to }, index) => ({
    id: `${edgeId(id, to)}-out`,
    width: 0,
    height: 0,
    x: vertical ? width * portRatio(index, outgoing.length) : width,
    y: vertical ? height : height * portRatio(index, outgoing.length),
    layoutOptions: { "elk.port.side": vertical ? "SOUTH" : "EAST" },
  }));

  return {
    id,
    width,
    height,
    layoutOptions: { "elk.portConstraints": "FIXED_POS" },
    ports: [
      ...ports,
      {
        id: `${id}-in`,
        x: vertical ? width / 2 : 0,
        y: vertical ? 0 : height / 2,
        width: 0,
        height: 0,
        layoutOptions: { "elk.port.side": vertical ? "NORTH" : "WEST" },
      },
    ],
  };
};

const layoutEdge = ({ from, to, label }: (typeof links)[number]): ElkExtendedEdge => {
  const id = edgeId(from, to);
  const lines = [label.de.split("\n"), label.en.split("\n")];
  const longest = Math.max(...lines.flat().map((line) => line.length));
  const rows = Math.max(...lines.map((locale) => locale.length));

  return {
    id,
    sources: [`${id}-out`],
    targets: [`${to}-in`],
    labels: label.de
      ? [
          {
            text: label.de,
            width: 18 + 7.8 * longest,
            height: 9 + 17 * rows,
          },
        ]
      : [],
  };
};

const point = ({ x, y }: { x: number; y: number }) => `${x} ${y}`;

// ELK emits cubic control points in triples for SPLINES and a single end point for straight runs.
const spline = (section: ElkEdgeSection) => {
  const points = [...(section.bendPoints ?? []), section.endPoint];
  const commands = [`M${point(section.startPoint)}`];

  for (let i = 0; i < points.length; i += 3) {
    const group = points.slice(i, i + 3);
    const command = ["", "L", "Q", "C"][group.length];

    commands.push(`${command}${group.map(point).join(" ")}`);
  }

  return commands.join(" ");
};

const placeEdge = (edge: ElkExtendedEdge) => {
  const [section] = edge.sections ?? [];

  if (!section) {
    throw new Error(`Missing ELK route: ${edge.id}`);
  }

  const [label = {}] = edge.labels ?? [];

  return {
    id: edge.id,
    path: spline(section),
    x: midpoint(label.x, label.width),
    y: midpoint(label.y, label.height),
  };
};

const placeNode = ({ id, width, height, x, y }: ElkNode) => {
  if (width === undefined || height === undefined || x === undefined || y === undefined) {
    throw new Error(`Incomplete ELK node: ${id}`);
  }

  return { id, width, height, x, y };
};

export const layoutDiagram = async (
  routes = links,
  direction: Direction = "RIGHT",
): Promise<DiagramLayout> => {
  const participating = new Set(routes.flatMap(({ from, to }) => [from, to]));

  const graph: ElkNode = await new ELK().layout({
    id: "auto",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction,
      "elk.edgeRouting": "SPLINES",
      "elk.layered.feedbackEdges": "true",
      "elk.layered.cycleBreaking.strategy": "GREEDY_MODEL_ORDER",
      "elk.layered.layering.strategy": "LONGEST_PATH_SOURCE",
      "elk.layered.spacing.nodeNodeBetweenLayers": "92",
      "elk.spacing.nodeNode": "42",
      "elk.spacing.edgeNode": "24",
      "elk.spacing.edgeEdge": "16",
      "elk.padding": "[top=32,left=32,bottom=32,right=32]",
    },
    children: Object.keys(steps)
      .filter(isStepId)
      .filter((id) => participating.has(id))
      .map((id) => layoutNode(id, routes, direction)),
    edges: routes.map(layoutEdge),
  });

  if (!graph.children || !graph.edges || !graph.width || !graph.height) {
    throw new Error("Missing ELK layout");
  }

  return {
    width: graph.width,
    height: graph.height,
    nodes: graph.children.map(placeNode),
    edges: graph.edges.map(placeEdge),
  };
};
