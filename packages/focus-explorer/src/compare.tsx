import { createMemo, createSignal, For, Show } from "solid-js";
import { Guide } from "./guide";
import { question } from "./diagram-labels";
import { profiles } from "./labels";
import { evaluate, firstDifference } from "./routing";
import { trees } from "./trees";
import type { Facts } from "./facts";
import type { Language } from "./locale";
import { translate } from "./locale";
import type { Tree } from "./tree-types";

interface ComparisonProps {
  lang: Language;
  facts: Facts;
}

const ComparisonRow = (props: ComparisonProps & { tree: Tree }) => {
  const t = translate(() => props.lang);
  const route = createMemo(() => evaluate(props.tree, props.facts));
  const baseline = createMemo(() => evaluate(trees[0], props.facts));

  const difference = () => {
    const index = firstDifference(baseline(), route());

    return index === undefined
      ? "—"
      : question(route().steps[index]?.id ?? `@${route().outcome}`, props.lang);
  };

  return (
    <tr>
      <th scope="row">
        {props.tree.name[props.lang]}
        <small>
          {props.tree.id === "skill" ? t("Referenz", "Reference") : t("Entwurf", "Draft")}
        </small>
      </th>
      <td>{profiles.get(route().profile)?.[props.lang]}</td>
      <td>{difference()}</td>
    </tr>
  );
};

export const Compare = (props: ComparisonProps & { verification: boolean }) => {
  const t = translate(() => props.lang);
  const [selected, setSelected] = createSignal(trees[1].id);
  const candidate = () => trees.find(({ id }) => id === selected()) ?? trees[1];

  return (
    <section class="pane compare">
      <h2>{t("Derselbe Fall, vier Regelwerke", "Same case, four rule sets")}</h2>
      <Show when={props.verification}>
        <p class="note">{t("Fall für die abschließende Prüfung", "Reserved verification case")}</p>
      </Show>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("Variante", "Variant")}</th>
              <th>{t("Ausgabe", "Output")}</th>
              <th>{t("Erste Abweichung zur Referenz", "First divergence from reference")}</th>
            </tr>
          </thead>
          <tbody>
            <For each={trees}>
              {(tree) => <ComparisonRow tree={tree} facts={props.facts} lang={props.lang} />}
            </For>
          </tbody>
        </table>
      </div>
      <label>
        {t("Variante im Detail", "Inspect variant")}
        <select
          value={selected()}
          onChange={(event) => {
            setSelected(event.currentTarget.value);
          }}
        >
          <For each={trees}>
            {(tree) => <option value={tree.id}>{tree.name[props.lang]}</option>}
          </For>
        </select>
      </label>
      <Guide tree={candidate()} facts={props.facts} lang={props.lang} />
    </section>
  );
};
