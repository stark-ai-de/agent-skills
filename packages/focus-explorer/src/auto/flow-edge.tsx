import { BaseEdge, EdgeLabelRenderer } from "@dschz/solid-flow";
import type { EdgeProps } from "@dschz/solid-flow";
import { Show } from "solid-js";
import { chartContext } from "./flow-context";
import { edgeSelected } from "./path";
import { placedEdges } from "./flow-model";

export const DecisionEdge = (props: EdgeProps) => {
  const chart = chartContext();
  const geometry = placedEdges[chart.direction].get(props.id);

  if (!geometry) {
    throw new Error(`Missing ELK edge: ${props.id}`);
  }

  const selected = () => edgeSelected(chart.selection.route(), props.source, props.target);

  return (
    <>
      <BaseEdge
        id={props.id}
        path={geometry.path}
        markerEnd={props.markerEnd}
        style={props.style}
        interactionWidth={20}
      />
      <Show when={props.label}>
        <EdgeLabelRenderer>
          <button
            type="button"
            class="branch-label nodrag nopan"
            style={{
              transform: `translate(-50%, -50%) translate(${geometry.x ?? 0}px, ${geometry.y ?? 0}px)`,
            }}
            data-path={selected() ? "on" : undefined}
            onClick={() => {
              chart.selection.pickEdge(props.source, props.target);
            }}
          >
            {props.label}
          </button>
        </EdgeLabelRenderer>
      </Show>
    </>
  );
};
