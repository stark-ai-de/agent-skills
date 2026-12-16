import { MarkerType } from "@dschz/solid-flow";
import type { Edge, Node } from "@dschz/solid-flow";
import type { Language } from "../locale";
import { edgeId, links } from "./ports";
import { edgeSelected } from "./path";
import { isStepId, steps } from "./steps";
import type { StepId } from "./steps";
import type { DiagramLayout, Direction } from "./geometry";

declare const __FOCUS_AUTO_LAYOUT__: Record<Direction, DiagramLayout>;
export const diagramLayout = (direction: Direction) => __FOCUS_AUTO_LAYOUT__[direction];

export const placedEdges = {
  RIGHT: new Map(diagramLayout("RIGHT").edges.map((edge) => [edge.id, edge])),
  DOWN: new Map(diagramLayout("DOWN").edges.map((edge) => [edge.id, edge])),
};

export const makeNodes = (
  direction: Direction,
  lang: Language,
  route: StepId[],
): Node<Record<string, never>, "focus">[] =>
  diagramLayout(direction).nodes.map(({ id, width, height, x, y }) => {
    if (!isStepId(id)) {
      throw new Error(`Unknown Focus step: ${id}`);
    }

    const active = route.includes(id);

    return {
      id,
      type: "focus",
      data: {},
      position: { x, y },
      width,
      height,
      ariaRole: "button",
      ariaLabel: steps[id].label[lang].replaceAll("\n", " "),
      domAttributes: { "aria-pressed": active ? "true" : "false" },
    };
  });

export const makeEdges = (
  lang: Language,
  route: StepId[],
): Edge<Record<string, never>, "decision">[] =>
  links.map(({ from, to, label }) => {
    const active = edgeSelected(route, from, to);
    const color = active ? "var(--path)" : "var(--edge)";

    return {
      id: edgeId(from, to),
      type: "decision",
      source: from,
      target: to,
      sourceHandle: edgeId(from, to),
      targetHandle: "in",
      class: active ? "chosen" : "",
      label: label[lang],
      style: {
        stroke: color,
        "stroke-width": active ? 2.8 : 2,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 11, height: 11 },
      ariaRole: "button",
      ariaLabel: [steps[from].label[lang], label[lang], steps[to].label[lang]]
        .filter(Boolean)
        .join(" → ")
        .replaceAll("\n", " "),
      domAttributes: { "aria-pressed": active ? "true" : "false" },
    };
  });
