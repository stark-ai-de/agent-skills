import { Handle, Position } from "@dschz/solid-flow";
import type { NodeProps } from "@dschz/solid-flow";
import { For, Show } from "solid-js";
import { dynamic } from "@solidjs/web";
import { chartContext } from "./flow-context";
import { highlightedResults } from "./examples";
import { iconFor } from "./icons";
import { edgeId, exits, portRatio } from "./ports";
import { edgeSelected } from "./path";
import { isStepId, steps } from "./steps";
import type { StepId } from "./steps";

const SourcePorts = (props: { id: StepId; vertical: boolean }) => {
  const chart = chartContext();
  const outgoing = exits(props.id);

  return (
    <For each={outgoing}>
      {({ to }, index) => {
        const connected = () => edgeSelected(chart.selection.route(), props.id, to);

        return (
          <Handle
            type="source"
            position={props.vertical ? Position.Bottom : Position.Right}
            id={edgeId(props.id, to)}
            isConnectable={false}
            class={connected() ? "live-port" : ""}
            style={{
              [props.vertical ? "left" : "top"]: `${100 * portRatio(index(), outgoing.length)}%`,
            }}
          />
        );
      }}
    </For>
  );
};

export const FocusNode = (props: NodeProps) => {
  const chart = chartContext();
  const { id } = props;

  if (!isStepId(id)) {
    throw new Error(`Unknown Focus step: ${id}`);
  }

  const step = steps[id];
  const vertical = chart.direction === "DOWN";
  const Icon = dynamic(() => iconFor(id));

  const active = () => chart.selection.route().includes(id);

  return (
    <div
      class="instrument-node"
      data-tone={step.color}
      data-kind={step.kind}
      data-path={active() ? "on" : undefined}
      data-result={highlightedResults(chart.selection.route()).includes(id) ? "on" : undefined}
    >
      <Show when={id !== "start"}>
        <Handle
          type="target"
          position={vertical ? Position.Top : Position.Left}
          id="in"
          isConnectable={false}
          class={active() ? "live-port" : ""}
        />
      </Show>
      <Icon size={27} strokeWidth={2} aria-hidden="true" />
      <span class="node-title">{step.label[chart.lang]}</span>
      <SourcePorts id={id} vertical={vertical} />
    </div>
  );
};
