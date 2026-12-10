import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { esc as escape } from "./report-html-primitives.mjs";
import { readerStatusLines } from "./report-markdown.mjs";

const runtimeAssets = [
  "../assets/report-runtime.css",
  "../assets/report-runtime.js",
  "../assets/report-topic-navigation.mjs",
  "../assets/report-snapshot-controls.mjs",
  "../assets/report-table-interactions.mjs",
  "../assets/report-presentation.mjs",
  "../assets/report-editors.mjs",
  "../assets/report-browser-exports.mjs",
  "../assets/report-preview-bridge.mjs",
  "./lib/report-state-values.mjs",
  "./lib/report-state-edits.mjs",
  "./lib/report-state.mjs",
  "./lib/report-markdown.mjs",
];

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
  ] = await Promise.all(runtimeAssets.map((asset) => readFile(path.join(here, asset), "utf-8")));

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
