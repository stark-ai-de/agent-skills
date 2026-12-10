import { connections } from "./connections";
import type { StepId } from "./steps";

const successors = (id: StepId) =>
  connections.filter(({ from }) => from === id).map(({ to }) => to);

const defaultEnd = (prefix: StepId[]) => {
  const path = [...prefix];
  const visited = new Set<StepId>();
  let tail = path.at(-1);

  while (tail && !visited.has(tail)) {
    visited.add(tail);
    [tail] = successors(tail);

    if (tail) {
      path.push(tail);
    }
  }

  return path;
};

const pathBetween = (start: StepId, target: StepId, blocked: StepId[]) => {
  const queue: StepId[][] = [[start]];
  const seen = new Set([...blocked, start]);

  for (const path of queue) {
    const tail = path.at(-1);

    if (tail === target) {
      return path;
    }

    for (const id of successors(tail ?? start)) {
      if (!seen.has(id)) {
        seen.add(id);
        queue.push([...path, id]);
      }
    }
  }

  return null;
};

export const initialPath = () => defaultEnd(["start"]);

export const pathThrough = (current: StepId[], target: StepId) => {
  if (target === "start") {
    return initialPath();
  }

  if (current.includes(target)) {
    return current;
  }

  for (let i = current.length - 1; i >= 0; i -= 1) {
    const prefix = current.slice(0, i);
    const branch = pathBetween(current[i], target, prefix);

    if (branch) {
      return defaultEnd([...prefix, ...branch]);
    }
  }

  return current;
};

export const edgeSelected = (path: StepId[], from: string, to: string) =>
  path.some((id, i) => id === from && path[i + 1] === to);

export const pathVia = (current: StepId[], from: StepId, to: StepId) => {
  const route = pathThrough(current, from);
  const position = route.indexOf(from);

  return defaultEnd([...route.slice(0, position + 1), to]);
};
