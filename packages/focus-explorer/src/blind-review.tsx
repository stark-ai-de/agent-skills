import { createSignal, Show } from "solid-js";
import { translate } from "./locale";
import type { Language } from "./locale";
import { parseBatch } from "./review";
import type { Batch } from "./review";
import { downloadTemplate } from "./review-files";
import { ReviewSession } from "./review-session";
import { trees } from "./trees";

const revisions = new Map(trees.map(({ id, revision }) => [id, revision]));

const useRunImport = () => {
  const [batch, setBatch] = createSignal<Batch>();
  const [error, setError] = createSignal(false);
  let fileRevision = 0;

  const importFile = async (file?: File) => {
    if (!file) {
      return;
    }

    fileRevision += 1;

    const revision = fileRevision;

    try {
      if (file.size > 2_000_000) {
        throw new Error("File limit");
      }

      const input = parseBatch(await file.text(), revisions);

      if (revision === fileRevision) {
        setError(false);
        setBatch(input);
      }
    } catch {
      if (revision === fileRevision) {
        setError(true);
      }
    }
  };

  return { batch, error, importFile };
};

export const BlindReview = (props: { lang: Language; caseId: string; prompt: string }) => {
  const t = translate(() => props.lang);
  const { batch, error, importFile } = useRunImport();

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
          onClick={() => downloadTemplate(props.caseId, props.prompt)}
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
      <Show when={error()}>
        <p role="alert">
          {t(
            "Ungültige Testdatei. Prüfe Format, Pflichtangaben und Baumrevisionen.",
            "Invalid run file. Check its format, required metadata and tree revisions.",
          )}
        </p>
      </Show>
      <Show when={batch()} keyed>
        {(input) => <ReviewSession lang={props.lang} input={input} />}
      </Show>
    </section>
  );
};
