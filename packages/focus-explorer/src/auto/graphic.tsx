import { Background, SolidFlow, createNodeStore, createEdgeStore } from "@dschz/solid-flow";
import { createEffect } from "solid-js";
import "@dschz/solid-flow/style.css";
import { ChartContext } from "./flow-context";
import type { ChartProps } from "./flow-context";
import { FlowControls } from "./flow-controls";
import { DecisionEdge } from "./flow-edge";
import { FocusNode } from "./flow-node";
import { makeEdges, makeNodes } from "./flow-model";
import { isStepId } from "./steps";
import { openingFit } from "./view";

const nodeTypes = { focus: FocusNode };
const edgeTypes = { decision: DecisionEdge };

const useDiagram = (props: ChartProps) => {
  const nodeData = () => makeNodes(props.direction, props.lang, props.selection.route());

  const edgeData = () => makeEdges(props.lang, props.selection.route());
  const [nodes, setNodes] = createNodeStore<typeof nodeTypes>(nodeData());
  const [edges, setEdges] = createEdgeStore<typeof edgeTypes>(edgeData());

  createEffect(nodeData, (rows) => {
    setNodes((draft) => {
      for (const [i, row] of rows.entries()) {
        Object.assign(draft[i], { ariaLabel: row.ariaLabel, domAttributes: row.domAttributes });
      }
    });
  });
  createEffect(edgeData, (rows) => {
    setEdges((draft) => {
      for (const [i, row] of rows.entries()) {
        Object.assign(draft[i], {
          class: row.class,
          style: row.style,
          markerEnd: row.markerEnd,
          label: row.label,
          ariaLabel: row.ariaLabel,
          domAttributes: row.domAttributes,
        });
      }
    });
  });

  return { nodes, edges };
};

const selectByKeyboard = (
  event: KeyboardEvent,
  props: ChartProps,
  edges: ReturnType<typeof useDiagram>["edges"],
) => {
  if (!(event.target instanceof Element) || !["Enter", " "].includes(event.key)) {
    return;
  }

  const node = event.target.closest<HTMLElement>(".solid-flow__node");
  const edge = event.target.closest<SVGElement>(".solid-flow__edge");

  if (node?.dataset.id !== undefined && isStepId(node.dataset.id)) {
    props.selection.pickStep(node.dataset.id);
  } else if (edge) {
    const connection = edges.find(({ id }) => id === edge.dataset.id);

    if (connection) {
      props.selection.pickEdge(connection.source, connection.target);
    }
  }
};

export const Graphic = (props: ChartProps) => {
  const { nodes, edges } = useDiagram(props);

  return (
    <ChartContext value={props}>
      <div
        class="flow-chart"
        onKeyDown={(event) => {
          selectByKeyboard(event, props, edges);
        }}
      >
        <SolidFlow
          id="focus-auto"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={openingFit(props.direction)}
          minZoom={0.04}
          maxZoom={3}
          nodesDraggable={false}
          nodesConnectable={false}
          deleteKey={null}
          onNodeClick={({ node }) => {
            props.selection.pickStep(node.id);
          }}
          onEdgeClick={({ edge }) => {
            props.selection.pickEdge(edge.source, edge.target);
          }}
        >
          <Background
            variant="dots"
            gap={22}
            size={1.15}
            patternColor="var(--grid)"
            bgColor="var(--canvas)"
          />
          <FlowControls />
        </SolidFlow>
      </div>
    </ChartContext>
  );
};
