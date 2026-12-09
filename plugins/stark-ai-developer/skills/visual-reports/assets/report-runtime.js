/* Original, dependency-free browser enhancement. SPDX-License-Identifier: Apache-2.0 */
const all = (selector) => [...document.querySelectorAll(selector)];
const byId = (id) => document.querySelector(`#${CSS.escape(id)}`);

const wireSections = (draft, handlers) => {
  for (const root of all("[data-section-index]")) {
    const section = draft.sections[Number(root.dataset.sectionIndex)];

    if (Object.hasOwn(handlers, section.kind)) {
      handlers[section.kind](root, section);
    }
  }
};

(() => {
  const source = JSON.parse(document.querySelector("#report-data").textContent);
  const draft = structuredClone(source);
  const state = { hasUnsavedDraft: false, hasInvalidInput: false };

  const announce = (text) => {
    byId("report-status").textContent = text;
  };

  ReportState.validateRevision(source);
  document.documentElement.classList.add("js");

  const guide = document.querySelector(".topic-guide");
  const activateTopic = setupTopicNavigation(guide);

  const working = () => ReportState.workingReport(source, draft);

  const dirty = function dirty() {
    const current = working();
    state.hasUnsavedDraft = state.hasInvalidInput || Boolean(current.editing);
    updateLedgers(current);
    announce(
      current.editing
        ? "Nutzerbearbeitung im aktuellen Arbeitsstand. HTML, Markdown und JSON exportieren diesen Stand; das Original bleibt getrennt erhalten. Kein Upload."
        : "Keine Inhaltsabweichung zum Original. Keine Quellenprüfung oder externe Änderung.",
    );
  };

  window.visualReportView = buildPreviewBridge(state, guide, activateTopic, { all, byId });
  window.addEventListener("beforeunload", (event) => {
    if (state.hasUnsavedDraft) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  const exportCurrent = function exportCurrent(action) {
    const invalid = all("[data-prompt-field], [data-enabled], [data-rollout]").find(
      (input) => !validEditorInput(input),
    );

    if (invalid) {
      announce("Export blockiert: ungültige Editoreingabe korrigieren.");
      invalid.reportValidity();

      return;
    }

    try {
      const current = working();
      updateLedgers(current);
      action(current);
      announce(
        "Vollständiger Arbeitsstand exportiert. Nutzerbearbeitungen markiert; Original-Snapshot erhalten. Keine Quelldatei geändert.",
      );
    } catch (error) {
      announce(`Export fehlgeschlagen: ${error.message}`);
    }
  };

  byId("style").addEventListener("change", (event) => {
    document.documentElement.dataset.style = event.target.value;
    draft.style = event.target.value;
    dirty();
    announce(
      "Darstellung geändert; Inhalte und Exporte bleiben vollständig. Keine dauerhafte Präferenz gespeichert.",
    );
  });
  wireReportExports(source, exportCurrent, byId);

  const validateDraftInput = () => {
    state.hasInvalidInput = all("[data-prompt-field]").some((field) => !validEditorInput(field));

    if (state.hasInvalidInput) {
      state.hasUnsavedDraft = true;
      announce("Ungültige Editoreingabe; Export bis zur Korrektur blockiert.");
    }

    return !state.hasInvalidInput;
  };

  wireSections(draft, {
    comparison: (root) => wireComparison(root),
    table: (root, section) => wireTable(root, section.data),
    motion: (root, section) => wireMotion(root, section.data),
    prototype: (root, section) => wirePrototype(root, section.data),
    slides: (root) => wireSlides(root, source.presentation === "slides"),
    board: (root, section) => wireBoard(root, section, dirty),
    flags: (root, section) => wireFlags(root, section.data, dirty),
    prompt: (root, section) =>
      wirePrompt(root, section.data, {
        beforeEdit: validateDraftInput,
        dirty,
        json: reportJson,
      }),
  });
})();
