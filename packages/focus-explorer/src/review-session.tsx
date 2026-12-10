import { createMemo, createSignal, For, Show } from "solid-js";
import { AnswerCard } from "./answer-card";
import { translate } from "./locale";
import type { Language } from "./locale";
import { blindOrder } from "./review";
import type { Batch } from "./review";
import { download } from "./review-files";
import { complete, eligible } from "./review-quality";
import type { Check, Grades } from "./review-quality";
import { trees } from "./trees";

const useReview = (input: Batch) => {
  const order = blindOrder(input.runs.length);

  const [grades, setGrades] = createSignal<Record<number, Grades>>({});
  const [preferred, setPreferred] = createSignal("");
  const [revealed, setRevealed] = createSignal(false);
  const ready = createMemo(() => order.every((id) => complete(grades()[id] ?? {})));
  const qualified = createMemo(() => order.filter((id) => eligible(grades()[id] ?? {})));

  const grade = (id: number, check: Check, selected: string) => {
    const value = selected === "" ? undefined : selected === "yes";

    setPreferred("");
    setGrades((before) => ({ ...before, [id]: { ...before[id], [check]: value } }));
  };

  const preference = () => {
    if (qualified().length === 1) {
      const [id] = qualified();

      return input.runs[id].tree;
    }

    return preferred() === "tie" ? "tie" : (input.runs[Number(preferred() || -1)]?.tree ?? null);
  };

  const exportReview = () => {
    download("focus-review.json", {
      version: 2,
      batch: input,
      grades: input.runs.map((run, id) => ({ tree: run.tree, checks: grades()[id] })),
      preferred: preference(),
    });
  };

  return {
    order,
    grades,
    preferred,
    setPreferred,
    revealed,
    setRevealed,
    ready,
    qualified,
    grade,
    exportReview,
  };
};

type Review = ReturnType<typeof useReview>;

const ReviewActions = (props: { lang: Language; review: Review }) => {
  const t = translate(() => props.lang);

  return (
    <>
      <Show when={props.review.ready() && !props.review.revealed()}>
        <div class="actions">
          <Show when={props.review.qualified().length > 1}>
            <label class="check">
              <input
                type="radio"
                name="readability"
                checked={props.review.preferred() === "tie"}
                onChange={() => {
                  props.review.setPreferred("tie");
                }}
              />
              {t("Gleichstand", "Tie")}
            </label>
          </Show>
          <button
            type="button"
            disabled={props.review.qualified().length > 1 && !props.review.preferred()}
            onClick={() => {
              props.review.setRevealed(true);
            }}
          >
            {t("Varianten aufdecken", "Reveal variants")}
          </button>
        </div>
      </Show>
      <Show when={props.review.revealed()}>
        <button type="button" onClick={props.review.exportReview}>
          {t("Bewertung exportieren", "Export review")}
        </button>
      </Show>
    </>
  );
};

const RunMetadata = (props: { reference: Batch["runs"][number]; lang: Language }) => {
  const t = translate(() => props.lang);

  return (
    <dl class="import-prompt">
      <dt>{t("Fall", "Case")}</dt>
      <dd>{props.reference.caseId}</dd>
      <dt>{t("Importierte Anfrage", "Imported request")}</dt>
      <dd>
        <pre>{props.reference.prompt}</pre>
      </dd>
      <dt>{t("Kontext", "Context")}</dt>
      <dd>
        <pre>{props.reference.context || "—"}</pre>
      </dd>
      <dt>{t("Modell", "Model")}</dt>
      <dd>{props.reference.model}</dd>
      <dt>{t("Aufwand", "Effort")}</dt>
      <dd>{props.reference.effort}</dd>
      <dt>{t("Tools", "Tools")}</dt>
      <dd>{props.reference.tools.join(", ") || "—"}</dd>
    </dl>
  );
};

export const ReviewSession = (props: { lang: Language; input: Batch }) => {
  const review = useReview(props.input);
  const [reference] = props.input.runs;
  const t = translate(() => props.lang);

  const revealedName = (id: number) => {
    const { tree } = props.input.runs[id];

    return review.revealed()
      ? (trees.find(({ id: key }) => key === tree)?.name[props.lang] ?? tree)
      : undefined;
  };

  return (
    <>
      <RunMetadata reference={reference} lang={props.lang} />
      <div class="answers">
        <For each={review.order}>
          {(id, index) => (
            <AnswerCard
              lang={props.lang}
              label={`${t("Antwort", "Answer")} ${String.fromCodePoint(65 + index())}`}
              answer={props.input.runs[id].answer}
              revealedName={revealedName(id)}
              grades={review.grades()[id] ?? {}}
              canChoose={review.ready() && !review.revealed() && review.qualified().includes(id)}
              preferred={review.preferred() === String(id)}
              grade={(check, choice) => {
                review.grade(id, check, choice);
              }}
              choose={() => {
                review.setPreferred(String(id));
              }}
            />
          )}
        </For>
      </div>
      <ReviewActions lang={props.lang} review={review} />
    </>
  );
};
