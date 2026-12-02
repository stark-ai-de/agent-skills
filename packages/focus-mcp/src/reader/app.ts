/* eslint-disable max-lines */
import { App } from "@modelcontextprotocol/ext-apps";
import { ReaderController } from "./controller.js";
import { statusKeys } from "./status.js";
import { renderSafeMarkdown } from "./render.js";
import { parseBridgeInput, parseBridgeResult } from "./validation.js";

const app = new App(
  { name: "stark AI Focus Reader", version: "1.0.0" },
  { tools: {} },
  { strict: true },
);

const reader = new ReaderController(async ({ markdown, options }, signal) => {
  const result = await app.callServerTool(
    { name: "format_text", arguments: { markdown, options } },
    signal ? { signal } : {},
  );

  if (result.isError) {
    throw new TypeError("formatting failed");
  }

  const parsed = parseBridgeResult(result.structuredContent);

  if (!parsed) {
    throw new TypeError("formatting returned invalid data");
  }

  return parsed;
});

const $ = (id: string): HTMLElement => {
  const node = document.querySelector(`#${id}`);

  if (!node) {
    throw new Error(`Missing Reader element: ${id}`);
  }

  if (!(node instanceof HTMLElement)) {
    throw new TypeError(`Reader element is not HTML: ${id}`);
  }

  return node;
};

const inputElement = (id: string): HTMLInputElement => {
  const node = $(id);

  if (!(node instanceof HTMLInputElement)) {
    throw new TypeError(`Reader element is not an input: ${id}`);
  }

  return node;
};

const textAreaElement = (id: string): HTMLTextAreaElement => {
  const node = $(id);

  if (!(node instanceof HTMLTextAreaElement)) {
    throw new TypeError(`Reader element is not a text area: ${id}`);
  }

  return node;
};

const buttonElement = (id: string): HTMLButtonElement => {
  const node = $(id);

  if (!(node instanceof HTMLButtonElement)) {
    throw new TypeError(`Reader element is not a button: ${id}`);
  }

  return node;
};

const status = $("status");
const preview = $("preview");
const ratio = inputElement("ratio");
const ratioOutput = $("ratio-output");
const minimum = inputElement("minimum");
const source = textAreaElement("source");

const copyOriginal = buttonElement("copy-original");
const copyFormatted = buttonElement("copy-formatted");
const manual = $("manual-copy");
const copyField = textAreaElement("copy-field");

const labels = {
  en: {
    title: "Focus Reader",
    view: "View",
    original: "Original",
    formatted: "Formatted",
    ratio: "Prefix ratio",
    minimum: "Minimum word length",
    reset: "Reset",
    edit: "Edit source",
    source: "Original Markdown",
    apply: "Apply source",
    copyOriginal: "Copy original",
    copyFormatted: "Copy formatted Markdown",
    manual: "Select and copy manually",
    controls: "Reader controls",
    preview: "Reader preview",
    waiting: "Waiting for Reader data…",
    ready: "Ready",
    formattedStatus: "Formatted",
    unchanged: "Unchanged",
    originalStatus: "Original",
    loading: "Loading…",
    refresh: "Refresh required",
    unavailable: "Formatting unavailable. Retry when ready.",
    missingSource: "Paste the original passage or reopen Reader to recompute.",
    invalidData: "Invalid Reader data",
  },
  de: {
    title: "Fokus-Lesemodus",
    view: "Ansicht",
    original: "Original",
    formatted: "Formatiert",
    ratio: "Präfix-Anteil",
    minimum: "Minimale Wortlänge",
    reset: "Zurücksetzen",
    edit: "Quelle bearbeiten",
    source: "Original-Markdown",
    apply: "Quelle anwenden",
    copyOriginal: "Original kopieren",
    copyFormatted: "Formatiertes Markdown kopieren",
    manual: "Manuell markieren und kopieren",
    controls: "Lesemodus-Steuerung",
    preview: "Lesemodus-Vorschau",
    waiting: "Warte auf Lesemodus-Daten…",
    ready: "Bereit",
    formattedStatus: "Formatiert",
    unchanged: "Unverändert",
    originalStatus: "Original",
    loading: "Wird geladen…",
    refresh: "Aktualisierung erforderlich",
    unavailable: "Formatierung nicht verfügbar. Erneut versuchen.",
    missingSource: "Originaltext einfügen oder den Lesemodus erneut öffnen.",
    invalidData: "Ungültige Lesemodus-Daten",
  },
};

const language = navigator.language.toLowerCase().startsWith("de") ? "de" : "en";

document.documentElement.lang = language;

const localized = (key: string | undefined): string => {
  if (!key || !(key in labels.en)) {
    return labels[language].invalidData;
  }

  // SAFETY: The own-key check above proves this runtime dataset value is a label key.
  const known = key as keyof typeof labels.en;

  return labels[language][known];
};

for (const node of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
  node.textContent = localized(node.dataset.i18n);
}

for (const node of document.querySelectorAll<HTMLElement>("[data-i18n-aria]")) {
  node.setAttribute("aria-label", localized(node.dataset.i18nAria));
}

const render = () => {
  const state = reader.snapshot();
  status.textContent = localized(statusKeys.get(state.status));
  preview.innerHTML = renderSafeMarkdown(state.displayMarkdown, language);
  ratio.value = String(state.options.prefixRatio);
  ratioOutput.textContent = ratio.value;
  minimum.value = String(state.options.minWordLength);
  source.value = state.original ?? "";

  const selected = document.querySelector(
    `input[name=view][value=${state.options.enabled ? "formatted" : "original"}]`,
  );

  if (selected instanceof HTMLInputElement) {
    selected.checked = true;
  }

  ratio.disabled = state.loading;
  minimum.disabled = state.loading;
  copyOriginal.disabled = !state.canCopyOriginal;
  copyFormatted.disabled = !state.canCopyFormatted;
};

app.addEventListener("toolinput", ({ arguments: args }) => {
  const input = parseBridgeInput(args);

  if (input) {
    reader.receiveInput(input);
  } else {
    reader.reportInvalidBridgeData();
  }

  render();
});

app.addEventListener("toolresult", (result) => {
  const data = parseBridgeResult(result.structuredContent);

  if (data) {
    reader.receiveResult(data);
  } else {
    reader.reportInvalidBridgeData();
  }

  render();
});

for (const input of document.querySelectorAll<HTMLInputElement>("input[name=view]")) {
  input.addEventListener("change", () => {
    reader.setEnabled(input.value === "formatted");
    render();

    if (input.value === "formatted") {
      reader.refresh().then(render).catch(render);
    }
  });
}

ratio.addEventListener("input", () => {
  ratioOutput.textContent = ratio.value;
});

ratio.addEventListener("change", () => {
  reader.setRatio(Number(ratio.value));
  render();

  if (reader.snapshot().options.enabled) {
    reader.refresh().then(render).catch(render);
  }
});

let keyboardTimer: ReturnType<typeof setTimeout>;

ratio.addEventListener("keydown", () => {
  clearTimeout(keyboardTimer);
  keyboardTimer = setTimeout(() => {
    reader.setRatio(Number(ratio.value));

    if (reader.snapshot().options.enabled) {
      reader.refresh().then(render).catch(render);
    }
  }, 300);
});

minimum.addEventListener("change", () => {
  reader.setMinWordLength(Number(minimum.value));
  render();

  if (reader.snapshot().options.enabled) {
    reader.refresh().then(render).catch(render);
  }
});

$("apply").addEventListener("click", () => {
  reader.applySource(source.value);
  render();

  if (reader.snapshot().options.enabled) {
    reader.refresh().then(render).catch(render);
  }
});

$("reset").addEventListener("click", () => {
  reader.reset();
  render();

  if (reader.snapshot().options.enabled) {
    reader.refresh().then(render).catch(render);
  }
});

const copy = async (text: string) => {
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error("Clipboard unavailable");
    }

    await navigator.clipboard.writeText(text);
    manual.hidden = true;
  } catch {
    copyField.value = text;
    manual.hidden = false;
    copyField.focus();
    copyField.select();
  }
};

copyOriginal.addEventListener("click", () => {
  copy(reader.snapshot().original ?? "").catch(render);
});

copyFormatted.addEventListener("click", () => {
  copy(reader.snapshot().displayMarkdown).catch(render);
});

render();

app.connect().catch(render);
