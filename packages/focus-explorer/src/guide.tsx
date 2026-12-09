import { createMemo, Show } from "solid-js";
import { explanations, profiles } from "./labels";
import { evaluate } from "./routing";
import type { Facts } from "./facts";
import type { Language } from "./locale";
import { translate } from "./locale";
import type { Tree } from "./tree-types";
import { DecisionDiagram } from "./decision-diagram";

export const Guide = (props: { tree: Tree; facts: Facts; lang: Language }) => {
  const result = createMemo(() => evaluate(props.tree, props.facts));
  const t = translate(() => props.lang);

  return (
    <>
      <div class="result" data-profile={result().profile} aria-live="polite">
        <span class="overline">{t("Erwartete Ausgabe", "Expected output")}</span>
        <h2>{profiles.get(result().profile)?.[props.lang]}</h2>
        <p>{explanations.get(result().profile)?.[props.lang]}</p>
        <Show when={props.facts.format === "artifact-explanation"}>
          <p>
            {t(
              "Artefakt bleibt im Zielformat. Das Profil gilt für die separate Erklärung.",
              "The artifact follows its required format. The profile applies to the separate explanation.",
            )}
          </p>
        </Show>
        <Show when={props.facts.observed}>
          <p>
            {t(
              "Für diese Antwort muss der tatsächliche Zustand ermittelt werden.",
              "This answer requires observing the actual state.",
            )}
          </p>
        </Show>
        <Show when={props.facts.audience === "agent" && result().outcome === "manual"}>
          <p>
            {t(
              "Das Profil gilt für den Freitext der strukturierten Übergabe.",
              "The profile applies to the free text in the structured handoff.",
            )}
          </p>
        </Show>
        <div class="chips">
          <span>Bionic Reading · {result().bionic ? t("An", "On") : t("Aus", "Off")}</span>
          <span>
            Ponytail · {result().ponytail === "off" ? t("Aus", "Off") : result().ponytail}
          </span>
        </div>
      </div>
      <DecisionDiagram tree={props.tree} result={result()} lang={props.lang} />
    </>
  );
};
