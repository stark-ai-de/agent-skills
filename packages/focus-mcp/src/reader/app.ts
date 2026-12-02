import { $, inputElement, textAreaElement, buttonElement } from "./elements.js";
import { bindCopyActions } from "./copy.js";
import { App } from "@modelcontextprotocol/ext-apps";
import { invalidReaderRequest, ReaderController } from "./controller.js";
import { readerLanguage, localized, setLanguage } from "./localization.js";
import { statusKeys } from "./status.js";
import { renderSafeMarkdown } from "./render.js";
import { permanentFailure, parseBridgeInput, parseBridgeResult } from "./validation.js";

const app = new App(
  { name: "stark AI Focus Reader", version: "1.0.2" },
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

const updateCopyActions = bindCopyActions(reader);
const viewInputs = document.querySelectorAll<HTMLInputElement>("input[name=view]");
const reset = buttonElement("reset");

let lastSource: string | undefined;
let draftRatio: number | undefined;

const render = () => {
  const state = reader.snapshot();
  status.textContent = localized(statusKeys.get(state.status));
  preview.replaceChildren(renderSafeMarkdown(state.displayMarkdown, document, readerLanguage()));
  ratio.value = String(draftRatio ?? state.options.prefixRatio);
  ratioOutput.textContent = ratio.value;
  minimum.value = String(state.options.minWordLength);

  if (state.original !== lastSource) {
    source.value = state.original ?? "";
    lastSource = state.original;
  }

  $("retry").hidden = !state.canRetry || state.loading;

  for (const input of viewInputs) {
    input.checked = (input.value === "formatted") === state.options.enabled;
    input.disabled = !state.canRecompute;
  }

  reset.disabled = !state.canRecompute;
  ratio.disabled = !state.canRecompute;
  minimum.disabled = !state.canRecompute;
  updateCopyActions(state);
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

let pointerRatio = false;
let keyboardTimer: ReturnType<typeof setTimeout>;

const commitRatio = () => {
  clearTimeout(keyboardTimer);
  const value = draftRatio;
  draftRatio = undefined;

  if (value === undefined || value === reader.snapshot().options.prefixRatio) {
    return false;
  }

  reader.setRatio(value);

  return true;
};

const refreshRatio = () => {
  if (commitRatio()) {
    refreshView();
  }
};

for (const input of viewInputs) {
  input.addEventListener("change", () => {
    commitRatio();
    reader.setEnabled(input.value === "formatted");
    refreshView();
  });
}

ratio.addEventListener("pointerdown", () => {
  pointerRatio = true;
  clearTimeout(keyboardTimer);
});

ratio.addEventListener("pointerup", () => {
  pointerRatio = false;
  refreshRatio();
});

ratio.addEventListener("pointercancel", () => {
  pointerRatio = false;
  draftRatio = undefined;
  render();
});

ratio.addEventListener("input", () => {
  draftRatio = Number(ratio.value);
  ratioOutput.textContent = ratio.value;

  if (!pointerRatio) {
    clearTimeout(keyboardTimer);
    keyboardTimer = setTimeout(refreshRatio, 300);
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
  const { original } = reader.snapshot();
  reader.applySource(
    original !== undefined && source.value === original.replaceAll(/\r\n?/gu, "\n")
      ? original
      : source.value,
  );
  refreshView();
});

$("retry").addEventListener("click", refreshView);

reset.addEventListener("click", () => {
  clearTimeout(keyboardTimer);
  draftRatio = undefined;
  reader.reset();
  refreshView();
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
