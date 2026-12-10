import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { esc as escape } from "./report-html-primitives.mjs";
import { chartText, readerMarkdown, readerStatusLines, stateMarkdown } from "./report-markdown.mjs";
import { editNotice, originalReport, validateRevision, workingReport } from "./report-state.mjs";

const runtimeAssets = [
  new URL("../../assets/report-runtime.css", import.meta.url),
  new URL("../../assets/report-runtime.js", import.meta.url),
  new URL("../../assets/report-topic-navigation.mjs", import.meta.url),
  new URL("../../assets/report-snapshot-controls.mjs", import.meta.url),
  new URL("../../assets/report-table-interactions.mjs", import.meta.url),
  new URL("../../assets/report-presentation.mjs", import.meta.url),
  new URL("../../assets/report-editors.mjs", import.meta.url),
  new URL("../../assets/report-browser-exports.mjs", import.meta.url),
  new URL("../../assets/report-preview-bridge.mjs", import.meta.url),
  new URL("report-state-values.mjs", import.meta.url),
  new URL("report-state-edits.mjs", import.meta.url),
  new URL("report-state.mjs", import.meta.url),
  new URL("report-markdown.mjs", import.meta.url),
];

const runtimeApi = [
  originalReport,
  workingReport,
  validateRevision,
  editNotice,
  stateMarkdown,
  readerMarkdown,
  chartText,
]
  .map((method) => method.name)
  .join(", ");

export const loadHtmlRuntime = async function loadHtmlRuntime() {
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
  ] = await Promise.all(runtimeAssets.map((asset) => readFile(asset, "utf-8")));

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

  const runtime = `const ReportState = (() => {\n${modules}\nreturn { ${runtimeApi} };\n})();\n${enhancements}\n${browser}`;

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
