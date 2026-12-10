import { mountReaderControls, renderReaderRatio, renderReaderView } from "./view.js";
import { $, inputElement, textAreaElement, buttonElement } from "./elements.js";
import { bindCopyActions } from "./copy.js";
import { App } from "@modelcontextprotocol/ext-apps";
import { invalidReaderRequest, ReaderController } from "./controller.js";
import { readerLanguage, localized, setLanguage } from "./localization.js";
import { statusKeys } from "./status.js";
import { renderSafeMarkdown } from "./render.js";
import { permanentFailure, parseBridgeInput, parseBridgeResult } from "./validation.js";

const app = new App(
  { name: "stark AI Focus Reader", version: "1.0.6" },
  { tools: {} },
  { strict: true },
);

const reader = new ReaderController(async ({ markdown, options }, signal) => {
  const result = await app.callServerTool(
    { name: "format_text", arguments: { markdown, options } },
    signal ? { signal } : {},
  );

  if (result.isError === true) {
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

mountReaderControls();

const status = $("status");
const preview = $("preview");
const ratio = $("ratio");
const minimum = inputElement("minimum");
const source = textAreaElement("source");

const updateCopyActions = bindCopyActions(reader);
const view = $("view");
const reset = buttonElement("reset");

let lastSource: string | undefined;
let draftRatio: number | undefined;

const render = () => {
  const state = reader.snapshot();
  status.textContent = localized(statusKeys.get(state.status));
  preview.replaceChildren(renderSafeMarkdown(state.displayMarkdown, document, readerLanguage()));
  renderReaderRatio(
    ratio,
    draftRatio ?? state.options.prefixRatio,
    !state.canRecompute,
    changeRatio,
  );
  minimum.value = String(state.options.minWordLength);

  if (state.original !== lastSource) {
    source.value = state.original ?? "";
    lastSource = state.original;
  }

  $("retry").hidden = !state.canRetry || state.loading;

  renderReaderView(view, state.options.enabled, !state.canRecompute, changeView);

  reset.disabled = !state.canRecompute;
  minimum.disabled = !state.canRecompute;
  updateCopyActions(state);
};

app.addEventListener("toolinput", ({ arguments: args }) => {
  const input = parseBridgeInput(args);

  if (input) {
    reader.receive({ kind: "input", input });
  } else {
    reader.receive({ kind: "invalid" });
  }

  render();
});

app.addEventListener("toolresult", (result) => {
  if (result.isError === true) {
    if (permanentFailure(result.structuredContent)) {
      reader.receive({ kind: "invalid" });
    } else {
      reader.receive({ kind: "unavailable" });
    }

    render();

    return;
  }

  const data = parseBridgeResult(result.structuredContent);

  if (data) {
    reader.receive({ kind: "result", result: data });
  } else {
    reader.receive({ kind: "invalid" });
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

  reader.edit({ kind: "ratio", prefixRatio: value });

  return true;
};

const refreshRatio = () => {
  if (commitRatio()) {
    refreshView();
  }
};

const changeView = (enabled: boolean) => {
  commitRatio();
  reader.edit({ kind: "enabled", enabled });
  refreshView();
};

ratio.addEventListener("pointerdown", (event) => {
  if (!(event.target instanceof Element) || !event.target.hasPointerCapture(event.pointerId)) {
    return;
  }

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

const changeRatio = (value: number) => {
  draftRatio = value;
  const state = reader.snapshot();
  renderReaderRatio(ratio, value, !state.canRecompute, changeRatio);

  if (!pointerRatio) {
    clearTimeout(keyboardTimer);
    keyboardTimer = setTimeout(refreshRatio, 300);
  }
};

minimum.addEventListener("change", () => {
  if (minimum.value === "" || !minimum.reportValidity()) {
    return;
  }

  reader.edit({ kind: "minimum", minWordLength: Number(minimum.value) });
  refreshView();
});

$("apply").addEventListener("click", () => {
  const { original } = reader.snapshot();
  reader.edit({
    kind: "source",
    markdown:
      original !== undefined && source.value === original.replaceAll(/\r\n?/gu, "\n")
        ? original
        : source.value,
  });
  refreshView();
});

$("retry").addEventListener("click", refreshView);

reset.addEventListener("click", () => {
  clearTimeout(keyboardTimer);
  draftRatio = undefined;
  reader.edit({ kind: "reset" });
  refreshView();
});

const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)");

const applyHostContext = () => {
  const context = app.getHostContext();
  const theme = context?.theme ?? (preferredTheme.matches ? "dark" : "light");
  setLanguage(context?.locale ?? navigator.language);
  document.documentElement.style.colorScheme = theme;
  document.documentElement.dataset.theme = theme;
  render();
};

app.addEventListener("hostcontextchanged", applyHostContext);

preferredTheme.addEventListener("change", applyHostContext);

applyHostContext();

app.connect().then(applyHostContext).catch(render);
