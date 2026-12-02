import { $, inputElement, textAreaElement, buttonElement } from "./elements.js";
import { App } from "@modelcontextprotocol/ext-apps";
import { invalidReaderRequest, ReaderController } from "./controller.js";
import { readerLanguage, localized, setLanguage } from "./localization.js";
import { statusKeys } from "./status.js";
import { renderSafeMarkdown } from "./render.js";
import { permanentFailure, parseBridgeInput, parseBridgeResult } from "./validation.js";

const app = new App(
  { name: "stark AI Focus Reader", version: "1.0.1" },
  { tools: {} },
  { strict: true },
);

const reader = new ReaderController(async ({ markdown, options }, signal) => {
  const result = await app.callServerTool(
    { name: "format_text", arguments: { markdown, options } },
    signal ? { signal } : {},
  );

  if (result.isError) {
    if (permanentFailure(result.structuredContent)) {
      throw invalidReaderRequest;
    }

    throw new Error("Formatting unavailable");
  }

  const parsed = parseBridgeResult(result.structuredContent);

  if (!parsed) {
    throw invalidReaderRequest;
  }

  return parsed;
});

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

let lastSource: string | undefined;

const render = () => {
  const state = reader.snapshot();
  status.textContent = localized(statusKeys.get(state.status));
  preview.innerHTML = renderSafeMarkdown(state.displayMarkdown, readerLanguage());
  ratio.value = String(state.options.prefixRatio);
  ratioOutput.textContent = ratio.value;
  minimum.value = String(state.options.minWordLength);

  if (state.original !== lastSource) {
    source.value = state.original ?? "";
    lastSource = state.original;
  }

  $("retry").hidden = !state.canRetry || state.loading;

  const selected = document.querySelector(
    `input[name=view][value=${state.options.enabled ? "formatted" : "original"}]`,
  );

  if (selected instanceof HTMLInputElement) {
    selected.checked = true;
  }

  ratio.disabled = !state.canRecompute;
  minimum.disabled = !state.canRecompute;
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
  if (result.isError) {
    if (permanentFailure(result.structuredContent)) {
      reader.reportInvalidBridgeData();
    } else {
      reader.reportUnavailable();
    }

    render();

    return;
  }

  const data = parseBridgeResult(result.structuredContent);

  if (data) {
    reader.receiveResult(data);
  } else {
    reader.reportInvalidBridgeData();
  }

  render();
});

const refreshView = () => {
  const operation = reader.refresh();
  render();
  operation.then(render).catch(render);
};

for (const input of document.querySelectorAll<HTMLInputElement>("input[name=view]")) {
  input.addEventListener("change", () => {
    reader.setEnabled(input.value === "formatted");
    refreshView();
  });
}

let pointerRatio = false;
let keyboardTimer: ReturnType<typeof setTimeout>;

const commitRatio = () => {
  clearTimeout(keyboardTimer);
  const value = Number(ratio.value);

  if (value !== reader.snapshot().options.prefixRatio) {
    reader.setRatio(value);
    refreshView();
  }
};

ratio.addEventListener("pointerdown", () => {
  pointerRatio = true;
  clearTimeout(keyboardTimer);
});

ratio.addEventListener("pointerup", () => {
  pointerRatio = false;
  commitRatio();
});

ratio.addEventListener("pointercancel", () => {
  pointerRatio = false;
  render();
});

ratio.addEventListener("input", () => {
  ratioOutput.textContent = ratio.value;

  if (!pointerRatio) {
    clearTimeout(keyboardTimer);
    keyboardTimer = setTimeout(commitRatio, 300);
  }
});

minimum.addEventListener("change", () => {
  if (minimum.value === "" || !minimum.reportValidity()) {
    return;
  }

  reader.setMinWordLength(Number(minimum.value));
  refreshView();
});

$("apply").addEventListener("click", () => {
  reader.applySource(source.value);
  refreshView();
});

$("retry").addEventListener("click", refreshView);

$("reset").addEventListener("click", () => {
  clearTimeout(keyboardTimer);
  reader.reset();
  refreshView();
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

const applyHostContext = () => {
  const context = app.getHostContext();
  setLanguage(context?.locale ?? navigator.language);
  document.documentElement.style.colorScheme = context?.theme ?? "light dark";
  render();
};

app.addEventListener("hostcontextchanged", applyHostContext);

applyHostContext();

app.connect().then(applyHostContext).catch(render);
