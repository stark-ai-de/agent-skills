import { createEffect } from "solid-js";
import { Panel, useSolidFlow } from "@dschz/solid-flow";
import { Maximize, RotateCcw, ZoomIn, ZoomOut } from "@lucide/solid";
import { chartContext } from "./flow-context";
import { translate } from "../locale";
import { motionDuration, openingFit, overviewFit } from "./view";

interface ViewButtonProps {
  icon: typeof Maximize;
  label: string;
  run: () => Promise<boolean>;
}

const ViewButton = (props: ViewButtonProps) => (
  <button
    type="button"
    title={props.label}
    aria-label={props.label}
    onClick={() => {
      props.run().catch(console.error);
    }}
  >
    <props.icon aria-hidden="true" />
  </button>
);

export const FlowControls = () => {
  const chart = chartContext();
  const flow = useSolidFlow();
  const t = translate(() => chart.lang);

  createEffect(chart.selection.exampleId, (id) => {
    if (id) {
      flow
        .fitView({
          ...overviewFit,
          nodes: chart.selection.route().map((nodeId) => ({ id: nodeId })),
          duration: motionDuration(),
        })
        .catch(console.error);
    }
  });

  return (
    <Panel position="bottom-left">
      <div class="view-controls" role="group" aria-label={t("Diagrammansicht", "Diagram view")}>
        <ViewButton
          icon={Maximize}
          label={t("Gesamtansicht", "Fit diagram")}
          run={async () => await flow.fitView({ ...overviewFit, duration: motionDuration() })}
        />
        <ViewButton
          icon={ZoomIn}
          label={t("Vergrößern", "Zoom in")}
          run={async () => await flow.zoomIn({ duration: motionDuration() })}
        />
        <ViewButton
          icon={ZoomOut}
          label={t("Verkleinern", "Zoom out")}
          run={async () => await flow.zoomOut({ duration: motionDuration() })}
        />
        <ViewButton
          icon={RotateCcw}
          label={t("Ansicht zum Einstieg zurücksetzen", "Reset view to start")}
          run={async () =>
            await flow.fitView({
              ...openingFit(chart.direction),
              duration: motionDuration(),
            })
          }
        />
      </div>
    </Panel>
  );
};
