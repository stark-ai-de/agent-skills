import { ArrowDown, ArrowRight } from "@lucide/solid";
import { translate } from "../locale";
import type { Language } from "../locale";
import type { Direction } from "./geometry";

interface DirectionProps {
  lang: Language;
  direction: Direction;
  select: (direction: Direction) => void;
}

export const DirectionControls = (props: DirectionProps) => {
  const t = translate(() => props.lang);
  const horizontal = () => t("Von links nach rechts", "Left to right");
  const vertical = () => t("Von oben nach unten", "Top to bottom");

  return (
    <div class="view-controls" role="group" aria-label={t("Leserichtung", "Diagram direction")}>
      <button
        type="button"
        aria-label={horizontal()}
        title={horizontal()}
        aria-pressed={props.direction === "RIGHT" ? "true" : "false"}
        onClick={() => {
          props.select("RIGHT");
        }}
      >
        <ArrowRight aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={vertical()}
        title={vertical()}
        aria-pressed={props.direction === "DOWN" ? "true" : "false"}
        onClick={() => {
          props.select("DOWN");
        }}
      >
        <ArrowDown aria-hidden="true" />
      </button>
    </div>
  );
};
