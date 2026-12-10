// Original shared renderer. SPDX-License-Identifier: Apache-2.0
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { EXTRA_KINDS, validateExtra } from "./lib/blocks-v2.mjs";
import { validateV2, validateDecoration } from "./lib/report-extra-validation.mjs";
import { sourceLinks, icon, esc as escape } from "./lib/report-html-primitives.mjs";
import { editNotice, originalReport, validateRevision } from "./lib/report-state.mjs";
import { stateMarkdown } from "./lib/report-markdown.mjs";

import { topicView } from "./lib/report-topic-view.mjs";
import { loadHtmlRuntime } from "./lib/report-html-runtime.mjs";

import { caveats, renderBlock } from "./lib/report-html-blocks.mjs";

import { validateBasicBlock } from "./lib/report-block-validation.mjs";

import { validateReportMetadata } from "./lib/report-metadata-validation.mjs";

import { assertJsonRepresentable } from "./lib/report-json-validation.mjs";

import { reportFields } from "./lib/report-field-validation.mjs";

import { json, renderHtmlDocument } from "./lib/report-html-document.mjs";
import { runRendererCommand } from "./lib/report-renderer-command.mjs";

import { KINDS, STATES, safeUrl, date } from "./lib/report-schema-values.mjs";

const { assert, object, text, list, number, strings, ids, refs } = reportFields;

const styles = ["current", "balanced", "calm"];

const validateSections = function validateSections(report, known) {
  for (const section of report.sections) {
    assert(KINDS.includes(section.kind), `Unsupported block ${section.kind}`);
    text(section.title, "section.title");
    refs(section.sourceIds, known);
    strings(section.caveats, "section.caveats", true);
    object(section.data, "section.data");
    validateDecoration(section);

    if (EXTRA_KINDS.includes(section.kind)) {
      assert(report.schemaVersion === 2, "New blocks require schemaVersion 2");
      validateExtra(section, known);
      continue;
    }

    validateBasicBlock(section, {
      assert,
      date,
      ids,
      list,
      number,
      object,
      refs,
      strings,
      text,
      schemaVersion: report.schemaVersion,
      known,
      states: STATES,
    });
  }
};

/** Validate before rendering; never execute source markup, guessed URLs or expressions. */
export const validateReport = function validateReport(report) {
  assertJsonRepresentable(report);
  object(report, "report");
  assert([1, 2].includes(report.schemaVersion), "Unsupported schemaVersion");

  if (report.schemaVersion === 2) {
    validateV2(report);
  }

  const known = validateReportMetadata(report, {
    assert,
    ids,
    text,
    object,
    strings,
    list,
    safeUrl,
    styles,
    states: STATES,
  });

  validateSections(report, known);

  if (report.presentation === "slides") {
    assert(
      report.sections.some((section) => section.kind === "slides"),
      "Presentation requires a slides block",
    );
  }

  if (report.editing !== undefined) {
    validateRevision(report);
    validateReport(report.editing.original);
  }

  return report;
};

const sectionHtml = function sectionHtml(s, i, report, { topicHeading, omitHeading } = {}) {
  const heading = topicHeading ? "h3" : "h2";

  const headingHtml = omitHeading
    ? ""
    : `<${heading}>${icon(s.icon)}${escape(s.title)}</${heading}>`;

  return `<section id="block-${s.id}" data-section-index="${i}" data-kind="${s.kind}">${headingHtml}${caveats(s.caveats)}<p class="caveat" data-edit-notice${editNotice(report, s.id) ? "" : " hidden"}>${escape(editNotice(report, s.id))}</p>${renderBlock(s, report.sources, { date, json })}${(s.details ?? []).map((d, di) => `<details id="detail-${s.id}-${di}"><summary>${escape(d.title)}</summary><ul>${d.items.map((v) => `<li>${escape(v)}</li>`).join("")}</ul></details>`).join("")}<p class="muted">Quellen: ${sourceLinks(s.sourceIds, report.sources) || "Keine Quelle zugeordnet"}</p></section>`;
};

export const renderMarkdown = function renderMarkdown(report) {
  validateReport(report);

  return stateMarkdown(report);
};

export const renderReport = async function renderReport(report) {
  validateReport(report);
  const { css, runtime, csp } = await loadHtmlRuntime();
  const markdown = renderMarkdown(report);
  const original = originalReport(report);

  const guided =
    report.schemaVersion === 2 && !["reading", "slides"].includes(report.presentation)
      ? topicView(report, sectionHtml)
      : null;

  const html = renderHtmlDocument(report, {
    css,
    runtime,
    csp,
    markdown,
    original,
    guided,
    styles,
    sectionHtml,
  });

  return { html, markdown, json: json(report) };
};
/** Explicit local writes only. A new output directory prevents accidental report overwrite. */

export const writeReport = async function writeReport(report, directory) {
  const rendered = await renderReport(report);
  await mkdir(directory, { recursive: false });
  await Promise.all(
    [
      ["html", rendered.html],
      ["md", rendered.markdown],
      ["json", rendered.json],
    ].map(([ext, value]) =>
      writeFile(path.join(directory, `${report.id}.${ext}`), value, { flag: "wx" }),
    ),
  );

  if (report.editing) {
    await writeFile(
      path.join(directory, `${report.id}.original.json`),
      json(originalReport(report)),
      { flag: "wx" },
    );
  }

  return rendered;
};

export const extractReport = function extractReport(html) {
  const match = html.match(
    /<script type="application\/json" id="report-data">(?<data>[\s\S]*?)<\/script>/u,
  );

  assert(match, "No embedded visual-report data found");

  return validateReport(JSON.parse(match.groups.data));
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  void (async () => {
    try {
      await runRendererCommand(process.argv.slice(2), {
        writeReport,
        extractReport,
        assert,
        json,
        renderReport,
        validateReport,
      });
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  })();
}
