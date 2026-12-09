export type Direction = "RIGHT" | "DOWN";

export interface NodePlacement {
  id: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface EdgePlacement {
  id: string;
  path: string;
  x?: number;
  y?: number;
}

export interface DiagramLayout {
  width: number;
  height: number;
  nodes: NodePlacement[];
  edges: EdgePlacement[];
}

export const midpoint = (start = 0, extent = 0) => start + extent / 2;
