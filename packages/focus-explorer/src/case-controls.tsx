import { For, Show } from "solid-js";
import { cases } from "./cases";
import { choices, flags } from "./labels";
import type { Facts } from "./facts";
import type { Language } from "./locale";
import { translate } from "./locale";

interface FactProps {
  lang: Language;
  facts: Facts;
  setFact: (key: keyof Facts, value: string | boolean) => void;
}

interface SampleProps {
  lang: Language;
  caseId: string;
  loadCase: (id: string) => void;
  example?: (typeof cases)[number];
  custom: string;
  setCustom: (text: string) => void;
}

const SampleFields = (props: SampleProps) => {
  const t = translate(() => props.lang);

  return (
    <>
      <label>
        {t("Beispiel wählen", "Choose an example")}
        <select
          value={props.caseId}
          onChange={(event) => {
            props.loadCase(event.currentTarget.value);
          }}
        >
          <For each={cases}>
            {(entry) => <option value={entry.id}>{entry.prompt[props.lang]}</option>}
          </For>
          <option value="custom">{t("Eigene Anfrage", "Custom request")}</option>
        </select>
      </label>
      <Show
        when={props.example}
        fallback={
          <label>
            {t("Eigener Text", "Custom text")}
            <textarea
              rows="4"
              value={props.custom}
              onInput={(event) => {
                props.setCustom(event.currentTarget.value);
              }}
            />
          </label>
        }
      >
        {(entry) => <blockquote>{entry().prompt[props.lang]}</blockquote>}
      </Show>
    </>
  );
};

const FactFields = (props: FactProps) => (
  <>
    <For each={choices}>
      {([key, label, values]) => (
        <label>
          {label[props.lang]}
          <select
            value={String(props.facts[key])}
            onChange={(event) => {
              const { value } = event.currentTarget;
              props.setFact(key, value);
            }}
          >
            <For each={values}>
              {([value, text]) => <option value={value}>{text[props.lang]}</option>}
            </For>
          </select>
        </label>
      )}
    </For>
    <BooleanFacts {...props} />
  </>
);

const BooleanFacts = (props: FactProps) => {
  const t = translate(() => props.lang);

  return (
    <fieldset>
      <legend>{t("Weitere Merkmale", "Additional facts")}</legend>
      <For each={flags}>
        {([key, label]) => (
          <label class="check">
            <input
              type="checkbox"
              checked={props.facts[key] === true}
              onChange={(event) => {
                const value = event.currentTarget.checked;
                props.setFact(key, value);
              }}
            />
            {label[props.lang]}
          </label>
        )}
      </For>
    </fieldset>
  );
};

export const CaseControls = (props: SampleProps & FactProps) => {
  const t = translate(() => props.lang);

  return (
    <aside class="pane controls">
      <h2>{t("Anfrage", "Request")}</h2>
      <SampleFields {...props} />
      <p class="note">
        {t(
          "Regelsimulation mit ausgewählten Merkmalen. Der Explorer wertet den Wortlaut nicht automatisch aus.",
          "Rule simulation based on selected facts. Explorer does not classify the prompt automatically.",
        )}
      </p>
      <FactFields lang={props.lang} facts={props.facts} setFact={props.setFact} />
      <button
        type="button"
        onClick={() => {
          props.loadCase(props.caseId);
        }}
      >
        {t("Merkmale zurücksetzen", "Reset facts")}
      </button>
    </aside>
  );
};
