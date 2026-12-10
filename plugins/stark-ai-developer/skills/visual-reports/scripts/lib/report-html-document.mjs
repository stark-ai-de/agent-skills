import { esc as escape } from "./report-html-primitives.mjs";
import { caveats } from "./report-html-blocks.mjs";
import { renderReaderHandoff } from "./report-html-runtime.mjs";
import { editNotice } from "./report-state.mjs";

export const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const scriptJson = (value) =>
  json(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");

const sourceEntries = function sourceEntries(sources) {
  return sources
    .map(
      (s) =>
        `<li id="source-${s.id}">${s.url ? `<a rel="noreferrer noopener" href="${escape(s.url)}">${escape(s.label)}</a>` : escape(s.label)} · ${escape(s.state)}${s.asOf ? ` · Stand: ${escape(s.asOf)}` : ""}</li>`,
    )
    .join("");
};

const reportHeader = function reportHeader(report, guided) {
  return `<header><h1>${escape(report.title)}</h1>${guided ? "" : `<p class="takeaway">${escape(report.takeaway)}</p>`}${caveats(report.criticalCaveats)}${renderReaderHandoff(report)}<p class="caveat" id="edit-status"${report.editing ? "" : " hidden"}>${escape(editNotice(report))}</p><p class="status" id="report-status" role="status" aria-live="polite"></p><noscript><p>${guided ? "Themen lassen sich ohne JavaScript auswählen; der Schieberegler benötigt JavaScript." : "Statische Vollansicht. Filter, Präsentation, Bewegung und lokale Editoren benötigen JavaScript; Quellen und Exporte bleiben lesbar."}</p></noscript></header>`;
};

export const renderHtmlDocument = function renderHtmlDocument(
  report,
  { css, runtime, csp, markdown, original, guided, styles, sectionHtml },
) {
  return `<!doctype html>\n<html lang="de" data-style="${report.style ?? "current"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${escape(csp)}"><title>${escape(report.title)}</title><style>${css}\n${guided?.selectors ?? ""}</style></head><body data-presentation="${guided ? "topics" : "reading"}"><a class="skip" href="#content">Zum Inhalt</a>${reportHeader(report, guided)}${guided ? guided.html : `<nav aria-label="Abschnitte">${report.sections.map((section) => `<a href="#block-${section.id}">${escape(section.title)}</a>`).join("")}</nav><main id="content">${report.sections.map((section, index) => sectionHtml(section, index, report)).join("")}</main>`}${guided ? `<details class="source-catalog"><summary>Quellen und Evidenz</summary>` : ""}<section aria-label="Quellen"><h2>Quellen und Evidenz</h2><ul class="source-list">${sourceEntries(report.sources)}</ul></section>${guided ? "</details>" : ""}<footer class="report-tooling" aria-label="Report-Tooling"><details id="report-toolbox"><summary>Bericht-Werkzeuge · Export &amp; Darstellung</summary><p class="muted">Werkzeuge für diesen Bericht; kein Teil des behandelten Themas.</p><div class="toolbar js-only"><label>Stil <select id="style">${styles.map((v, i) => `<option value="${v}"${(report.style ?? "current") === v ? " selected" : ""}>${["Aktuell", "Mittelweg", "Ruhiger"][i]}</option>`).join("")}</select></label><button id="export-draft">Aktuelles HTML</button><button id="export-md">Aktuelles Markdown</button><button id="export-json">Aktuelles JSON</button><button id="export-original">Original-Snapshot</button><button id="export-settings">Stil exportieren</button></div><details class="agent-ledger" id="complete-json"><summary>Vollständiger JSON-Datenstand (auch ohne JavaScript lesbar)</summary><pre id="report-json">${escape(json(report))}</pre></details><details class="agent-ledger" id="complete-markdown"><summary>Vollständiges Markdown (ungefiltert)</summary><pre id="report-markdown">${escape(markdown)}</pre></details><details class="agent-ledger"><summary>Original-Snapshot (getrennt, unverändert)</summary><pre id="report-original">${escape(json(original))}</pre></details></details><p class="print-note">Aktueller Arbeitsstand; Nutzerbearbeitungen sind keine neue Quellenprüfung. Original-Snapshot bleibt getrennt erhalten.</p></footer><script type="application/json" id="report-data">${scriptJson(report)}</script><script>${runtime}</script></body></html>\n`;
};
