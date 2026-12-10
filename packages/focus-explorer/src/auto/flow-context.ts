import { createContext, useContext } from "solid-js";
import type { Language } from "../locale";
import type { Selection } from "./selection";

import type { Direction } from "./geometry";

export interface ChartProps {
  direction: Direction;
  lang: Language;
  selection: Selection;
}

export const ChartContext = createContext<ChartProps>();

export const chartContext = () => useContext(ChartContext);
