import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { esc as escape } from "./report-html-primitives.mjs";
import { readerStatusLines } from "./report-markdown.mjs";

export const loadHtmlRuntime = async function loadHtmlRuntime(here) {
  const [
    css,
    browser,
    topicNavigation,
    snapshotControls,
    tableInteractions,
    presentation,
    editors,
    exportControls,
    previewBridge,
    stateValues,
    stateEdits,
    stateModule,
    markdownModule,
  ] = await Promise.all([
    readFile(path.join(here, "../assets/report-runtime.css"), "utf-8"),
    readFile(path.join(here, "../assets/report-runtime.js"), "utf-8"),
    readFile(path.join(here, "../assets/report-topic-navigation.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-snapshot-controls.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-table-interactions.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-presentation.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-editors.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-browser-exports.mjs"), "utf-8"),
    readFile(path.join(here, "../assets/report-preview-bridge.mjs"), "utf-8"),
    readFile(path.join(here, "./lib/report-state-values.mjs"), "utf-8"),
    readFile(path.join(here, "./lib/report-state-edits.mjs"), "utf-8"),
    readFile(path.join(here, "./lib/report-state.mjs"), "utf-8"),
    readFile(path.join(here, "./lib/report-markdown.mjs"), "utf-8"),
  ]);

  const modules = [stateValues, stateEdits, stateModule, markdownModule]
    .map((source) => source.replaceAll(/^import \{[^\n]*\} from "[^"\n]+";\n|^export /gmu, ""))
    .join("\n");

  const enhancements = [
    topicNavigation,
    snapshotControls,
    tableInteractions,
    presentation,
    editors,
    exportControls,
    previewBridge,
  ]
    .map((source) => source.replaceAll(/^export /gmu, ""))
    .join("\n");

  const runtime = `const ReportState = (() => {\n${modules}\nreturn { originalReport, workingReport, validateRevision, editNotice, stateMarkdown, readerMarkdown, chartText };\n})();\n${enhancements}\n${browser}`;

  if (/<\/script/iu.test(runtime)) {
    throw new TypeError("Owned runtime contains an unsafe script end tag");
  }

  const digest = createHash("sha256").update(runtime).digest("base64");
  const csp = `default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;

  return { css, runtime, csp };
};

export const renderReaderHandoff = function renderReaderHandoff(report) {
  if (report.readerStatus) {
    return `<p class="reader-handoff" role="note" data-reader-state="${escape(report.readerStatus.state)}">${readerStatusLines(
      report,
    )
      .map((line, index) =>
        index === 0 ? `<strong>${escape(line)}</strong>` : `<span>${escape(line)}</span>`,
      )
      .join(" ")}</p>`;
  }

  return report.nextAction
    ? `<p class="next-action"><strong>Nächster Schritt:</strong> ${escape(report.nextAction)}</p>`
    : "";
};
