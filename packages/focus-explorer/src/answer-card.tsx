import { For, Show } from "solid-js";
import { translate, words } from "./locale";
import type { Language } from "./locale";
import { checks } from "./review-quality";
import type { Check, Grades } from "./review-quality";

const checkLabels = {
  task: words("Auftrag erfüllt", "Task fulfilled"),
  format: words("Format eingehalten", "Format preserved"),
  evidence: words("Belege erhalten", "Evidence preserved"),
};

interface CardProps {
  lang: Language;
  label: string;
  answer: string;
  revealedName?: string;
  grades: Grades;
  canChoose: boolean;
  preferred: boolean;
  grade: (check: Check, selected: string) => void;
  choose: () => void;
}

const gradeValue = (value: boolean | undefined) => {
  if (value === undefined) {
    return "";
  }

  return value ? "yes" : "no";
};

export const AnswerCard = (props: CardProps) => {
  const t = translate(() => props.lang);

  return (
    <article>
      <h3>{props.label}</h3>
      <Show when={props.revealedName}>
        <p>{props.revealedName}</p>
      </Show>
      <pre>{props.answer}</pre>
      <For each={checks}>
        {(check) => (
          <label>
            {checkLabels[check][props.lang]}
            <select
              value={gradeValue(props.grades[check])}
              disabled={props.revealedName !== undefined}
              onChange={(event) => {
                props.grade(check, event.currentTarget.value);
              }}
            >
              <option value="">{t("Bewerten", "Rate")}</option>
              <option value="yes">{t("Ja", "Yes")}</option>
              <option value="no">{t("Nein", "No")}</option>
            </select>
          </label>
        )}
      </For>
      <Show when={props.canChoose}>
        <label class="check">
          <input
            type="radio"
            name="readability"
            checked={props.preferred}
            onChange={props.choose}
          />
          {t("Am besten lesbar", "Most readable")}
        </label>
      </Show>
    </article>
  );
};
