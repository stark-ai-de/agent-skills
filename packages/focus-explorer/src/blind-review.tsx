import { createSignal, Show } from "solid-js";
import { translate } from "./locale";
import type { Language } from "./locale";
import { LegacyBatchError, parseBatch } from "./review";
import type { Batch, ReviewCase } from "./review";
import { downloadTemplate } from "./review-files";
import { ReviewSession } from "./review-session";
import { trees } from "./trees";

const revisions = new Map(trees.map(({ id, revision }) => [id, revision]));

const useRunImport = (selected: ReviewCase) => {
  const [batch, setBatch] = createSignal<Batch>();
  const [error, setError] = createSignal<"legacy" | "invalid">();
  let fileRevision = 0;

  const importFile = async (file?: File) => {
    if (!file) {
      return;
    }

    fileRevision += 1;
    setBatch(undefined);
    setError(undefined);

    const revision = fileRevision;

    try {
      if (file.size > 2_000_000) {
        throw new Error("File limit");
      }

      const input = parseBatch(await file.text(), revisions, selected);

      if (revision === fileRevision) {
        setBatch(input);
      }
    } catch (error_) {
      if (revision === fileRevision) {
        setError(error_ instanceof LegacyBatchError ? "legacy" : "invalid");
      }
    }
  };

  return { batch, error, importFile };
};

const ImportError = (props: { kind: "legacy" | "invalid"; lang: Language }) => {
  const t = translate(() => props.lang);

  return (
    <p role="alert">
      {props.kind === "legacy"
        ? t(
            "Alte Vorlage. Lade die neue Laufvorlage herunter.",
            "Legacy template. Download the new run template.",
          )
        : t(
            "Ungültige Testdatei. Prüfe Fall, Prompt, Laufbedingungen und Baumrevisionen.",
            "Invalid run file. Check the case, prompt, run settings and tree revisions.",
          )}
    </p>
  );
};

export const BlindReview = (props: { lang: Language; caseId: string; prompt: string }) => {
  const t = translate(() => props.lang);
  const { batch, error, importFile } = useRunImport({ caseId: props.caseId, prompt: props.prompt });

  return (
    <section class="pane review">
      <h2>{t("Antworten blind vergleichen", "Compare answers blind")}</h2>
      <p>
        {t(
          "Erzeuge Antworten extern mit gleichen Bedingungen und importiere die ausgefüllte Vorlage. Die Datei bleibt im Browser.",
          "Generate answers externally under matching conditions and import the completed template. The file stays in your browser.",
        )}
      </p>
      <div class="actions">
        <button
          type="button"
          onClick={() => {
            downloadTemplate(props.caseId, props.prompt);
          }}
          disabled={!props.prompt.trim()}
        >
          {t("Laufvorlage laden", "Download run template")}
        </button>
        <label>
          {t("Testdatei importieren", "Import run file")}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              void importFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </div>
      <Show when={error()} keyed>
        {(kind) => <ImportError kind={kind} lang={props.lang} />}
      </Show>
      <Show when={batch()} keyed>
        {(input) => <ReviewSession lang={props.lang} input={input} />}
      </Show>
    </section>
  );
};
