import { For } from "solid-js";
import { translate } from "../locale";
import type { Language } from "../locale";
import { examples, highlightedResults } from "./examples";
import type { Selection } from "./selection";
import { steps } from "./steps";

export const ExampleControls = (props: { lang: Language; selection: Selection }) => {
  const t = translate(() => props.lang);

  return (
    <div class="example-controls">
      <select
        aria-label={t("Beispiel wählen", "Choose an example")}
        value={props.selection.exampleId()}
        onChange={(event) => {
          props.selection.pickExample(event.currentTarget.value);
        }}
      >
        <option value="" disabled>
          {t("Beispiel wählen", "Choose an example")}
        </option>
        <For each={examples}>
          {(example) => <option value={example.id}>{example.prompt[props.lang]}</option>}
        </For>
      </select>
      <output aria-live="polite">
        {highlightedResults(props.selection.route())
          .map((id) => steps[id].label[props.lang].split("\n")[0])
          .join(" + ")}
      </output>
    </div>
  );
};
