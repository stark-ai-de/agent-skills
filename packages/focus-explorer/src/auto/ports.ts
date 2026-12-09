import { connections } from "./connections.ts";
import type { StepId } from "./steps.ts";

export const links = connections;

export const exits = (from: StepId) => links.filter((edge) => edge.from === from);

export const portRatio = (index: number, count: number) => (index + 1) / (count + 1);

export const edgeId = (from: string, to: string) => `${from}-${to}`;
