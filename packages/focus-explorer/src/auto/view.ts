import { diagramLayout } from "./flow-model";
import type { Direction } from "./geometry";

export const overviewFit = { padding: 24, minZoom: 0.04, maxZoom: 1.4 };

export const openingFit = (direction: Direction) => {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const layout = diagramLayout(direction);

  if (Math.min(width / layout.width, height / layout.height) >= 0.8) {
    return overviewFit;
  }

  const ids = width < 720 ? ["start", "coding"] : ["start", "coding", "ponytail", "task"];

  return { ...overviewFit, nodes: ids.map((id) => ({ id })), padding: width < 720 ? 22 : 52 };
};

export const motionDuration = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160;
