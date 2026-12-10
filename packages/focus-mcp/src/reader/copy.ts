import { $, buttonElement, textAreaElement } from "./elements.js";
import type { ReaderController } from "./controller.js";

type Source = "original" | "formatted";

type Snapshot = ReturnType<ReaderController["snapshot"]>;

const copyText = (source: Source, state: Snapshot) => {
  if (source === "original") {
    return state.original;
  }

  return state.canCopyFormatted ? state.displayMarkdown : undefined;
};

const copySelection = (
  event: ClipboardEvent,
  field: HTMLTextAreaElement,
  text: string | undefined,
) => {
  // A textarea normalizes CRLF even when read-only. Copy the full selected source verbatim.
  if (
    text !== undefined &&
    event.clipboardData &&
    field.selectionStart === 0 &&
    field.selectionEnd === field.value.length
  ) {
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
  }
};

export const bindCopyActions = (reader: ReaderController): ((state: Snapshot) => void) => {
  const original = buttonElement("copy-original");
  const formatted = buttonElement("copy-formatted");
  const manual = $("manual-copy");
  const field = textAreaElement("copy-field");
  let requested: { source: Source; text: string } | undefined;

  const clear = () => {
    requested = undefined;
    manual.hidden = true;
    field.value = "";
  };

  const copy = async (source: Source) => {
    clear();
    const text = copyText(source, reader.snapshot());

    if (text === undefined) {
      return;
    }

    const current = { source, text };
    requested = current;

    try {
      if (navigator.clipboard?.writeText !== undefined) {
        await navigator.clipboard.writeText(text);

        return;
      }
    } catch {
      // A host may expose the Clipboard API and still deny the write.
    }

    if (requested === current) {
      field.value = text;
      manual.hidden = false;
      field.focus();
      field.select();
    }
  };

  original.addEventListener("click", () => {
    void copy("original");
  });
  formatted.addEventListener("click", () => {
    void copy("formatted");
  });
  field.addEventListener("copy", (event) => {
    copySelection(event, field, requested?.text);
  });

  return (state: Snapshot) => {
    original.disabled = !state.canCopyOriginal;
    formatted.disabled = !state.canCopyFormatted;

    if (requested && copyText(requested.source, state) !== requested.text) {
      clear();
    }
  };
};
