import { App } from "@modelcontextprotocol/ext-apps";
import type { ReaderInput, ReaderResult } from "../contracts.js";
import { ReaderController } from "./controller.js";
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
  if (result.isError || !result.structuredContent) throw new Error("formatting failed");
  return result.structuredContent as unknown as ReaderResult;
});

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status"),
  preview = $("preview"),
  ratio = $("ratio") as HTMLInputElement,
  ratioOutput = $("ratio-output"),
  minimum = $("minimum") as HTMLInputElement,
  source = $("source") as HTMLTextAreaElement;
const copyOriginal = $("copy-original") as HTMLButtonElement,
  copyFormatted = $("copy-formatted") as HTMLButtonElement,
  manual = $("manual-copy"),
  copyField = $("copy-field") as HTMLTextAreaElement;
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
for (const node of document.querySelectorAll<HTMLElement>("[data-i18n]"))
  node.textContent = labels[language][node.dataset.i18n as keyof typeof labels.en];
for (const node of document.querySelectorAll<HTMLElement>("[data-i18n-aria]"))
  node.setAttribute(
    "aria-label",
    labels[language][node.dataset.i18nAria as keyof typeof labels.en],
  );

const statusKeys: Record<string, keyof typeof labels.en> = {
  "Waiting for Reader data…": "waiting",
  Ready: "ready",
  Formatted: "formattedStatus",
  Unchanged: "unchanged",
  Original: "originalStatus",
  "Loading…": "loading",
  "Refresh required": "refresh",
  "Formatting unavailable. Retry when ready.": "unavailable",
  "Paste the original passage or reopen Reader to recompute.": "missingSource",
  "Invalid Reader data": "invalidData",
};

function render() {
  const state = reader.snapshot();
  status.textContent = labels[language][statusKeys[state.status] ?? "invalidData"];
  preview.innerHTML = renderSafeMarkdown(state.displayMarkdown, language);
  ratio.value = String(state.options.prefixRatio);
  ratioOutput.textContent = ratio.value;
  minimum.value = String(state.options.minWordLength);
  source.value = state.original ?? "";
  (
    document.querySelector(
      `input[name=view][value=${state.options.enabled ? "formatted" : "original"}]`,
    ) as HTMLInputElement
  ).checked = true;
  ratio.disabled = state.loading;
  minimum.disabled = state.loading;
  copyOriginal.disabled = !state.canCopyOriginal;
  copyFormatted.disabled = !state.canCopyFormatted;
}
app.addEventListener("toolinput", ({ arguments: args }) => {
  const input = parseBridgeInput(args);
  if (input) reader.receiveInput(input);
  else reader.reportInvalidBridgeData();
  render();
});
app.addEventListener("toolresult", (result) => {
  const data = parseBridgeResult(result.structuredContent);
  if (data) reader.receiveResult(data);
  else reader.reportInvalidBridgeData();
  render();
});
document.querySelectorAll<HTMLInputElement>("input[name=view]").forEach((input) =>
  input.addEventListener("change", () => {
    reader.setEnabled(input.value === "formatted");
    render();
    if (input.value === "formatted") void reader.refresh().then(render);
  }),
);
ratio.addEventListener("input", () => {
  ratioOutput.textContent = ratio.value;
});
ratio.addEventListener("change", () => {
  reader.setRatio(Number(ratio.value));
  render();
  if (reader.snapshot().options.enabled) void reader.refresh().then(render);
});
let keyboardTimer: ReturnType<typeof setTimeout>;
ratio.addEventListener("keydown", () => {
  clearTimeout(keyboardTimer);
  keyboardTimer = setTimeout(() => {
    reader.setRatio(Number(ratio.value));
    if (reader.snapshot().options.enabled) void reader.refresh().then(render);
  }, 300);
});
minimum.addEventListener("change", () => {
  reader.setMinWordLength(Number(minimum.value));
  render();
  if (reader.snapshot().options.enabled) void reader.refresh().then(render);
});
$("apply").addEventListener("click", () => {
  reader.applySource(source.value);
  render();
  if (reader.snapshot().options.enabled) void reader.refresh().then(render);
});
$("reset").addEventListener("click", () => {
  reader.reset();
  render();
  if (reader.snapshot().options.enabled) void reader.refresh().then(render);
});
async function copy(text: string) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error();
    await navigator.clipboard.writeText(text);
    manual.hidden = true;
  } catch {
    copyField.value = text;
    manual.hidden = false;
    copyField.focus();
    copyField.select();
  }
}
copyOriginal.addEventListener("click", () => void copy(reader.snapshot().original ?? ""));
copyFormatted.addEventListener("click", () => void copy(reader.snapshot().displayMarkdown));
render();
void app.connect();
