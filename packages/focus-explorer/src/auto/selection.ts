import { createSignal } from "solid-js";
import { examples } from "./examples";
import { initialPath, pathThrough, pathVia } from "./path";
import { isStepId } from "./steps";

export const useSelection = () => {
  const [route, setRoute] = createSignal(initialPath());
  const [exampleId, setExampleId] = createSignal("");

  const pickExample = (id: string) => {
    const example = examples.find((item) => item.id === id);

    if (example) {
      setRoute(example.route);
      setExampleId(id);
    }
  };

  const pickStep = (id: string) => {
    if (isStepId(id)) {
      setExampleId("");
      setRoute((before) => pathThrough(before, id));
    }
  };

  const pickEdge = (from: string, to: string) => {
    if (isStepId(from) && isStepId(to)) {
      setExampleId("");
      setRoute((before) => pathVia(before, from, to));
    }
  };

  return { route, exampleId, pickExample, pickStep, pickEdge };
};

export type Selection = ReturnType<typeof useSelection>;
