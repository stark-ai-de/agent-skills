// SPDX-License-Identifier: Apache-2.0
export const reportJson = (value) => `${JSON.stringify(value, null, 2)}\n`;

const inertJson = (value) =>
  reportJson(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");

const download = function download(name, content, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const updateLedgers = function updateLedgers(current, root = document) {
  const get = (id) => root.querySelector(`#${id}`);
  get("report-data").textContent = inertJson(current);
  get("report-json").textContent = reportJson(current);
  get("report-markdown").textContent = ReportState.stateMarkdown(current);
  get("report-original").textContent = reportJson(ReportState.originalReport(current));
  get("edit-status").textContent = ReportState.editNotice(current);
  get("edit-status").hidden = !current.editing;

  for (const section of root.querySelectorAll("[data-section-index]")) {
    const note = section.querySelector("[data-edit-notice]");

    note.textContent = ReportState.editNotice(
      current,
      current.sections[Number(section.dataset.sectionIndex)].id,
    );
    note.hidden = !note.textContent;
  }
};

export const validEditorInput = function validEditorInput(input) {
  return (
    input.checkValidity() &&
    (input.type !== "number" || (input.value.trim() !== "" && Number.isFinite(input.valueAsNumber)))
  );
};

const snapshotHtml = function snapshotHtml(current) {
  const clone = document.documentElement.cloneNode(true);
  clone.classList.remove("js");
  clone.dataset.style = current.style ?? "current";
  clone.querySelector("#report-toolbox").open = false;
  resetSnapshotControls(clone);
  normalizeSnapshotSections(clone, current, reportJson);
  updateLedgers(current, clone);
  clone.querySelector("#report-status").textContent = current.editing
    ? "Exportierter Arbeitsstand mit gekennzeichneten Nutzerbearbeitungen."
    : "Vollständiger Datenstand; keine Inhaltsbearbeitung.";

  return `<!doctype html>\n${clone.outerHTML}\n`;
};

export const wireReportExports = (source, exportCurrent, byId) => {
  byId("export-json").addEventListener("click", () =>
    exportCurrent((current) => download(`${current.id}.json`, reportJson(current))),
  );
  byId("export-md").addEventListener("click", () =>
    exportCurrent((current) =>
      download(`${current.id}.md`, ReportState.stateMarkdown(current), "text/markdown"),
    ),
  );
  byId("export-draft").addEventListener("click", () =>
    exportCurrent((current) => download(`${current.id}.html`, snapshotHtml(current), "text/html")),
  );
  byId("export-original").addEventListener("click", () =>
    download(`${source.id}.original.json`, reportJson(ReportState.originalReport(source))),
  );
  byId("export-settings").addEventListener("click", () =>
    download(
      "visual-report-settings.json",
      reportJson({ version: 1, style: { preferred: byId("style").value } }),
    ),
  );
};
