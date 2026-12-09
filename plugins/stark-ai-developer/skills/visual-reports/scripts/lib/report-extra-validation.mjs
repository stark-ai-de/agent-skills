import { icons } from "../../assets/vendor/icons.mjs";
import { profiles, templates } from "./templates.mjs";

const assertField = (ok, field) => {
  if (!ok) {
    throw new TypeError(`${field}: invalid or missing value`);
  }
};

const checkText = (v, field, empty = false) =>
  assertField(Object.getPrototypeOf(v ?? false) === String.prototype && (empty || v.trim()), field);

const checkList = (v, field, empty = false) =>
  assertField(Array.isArray(v) && (empty || v.length), field);

export const validateDiagram = function validateDiagram(d, field, { assert, text }) {
  text(d.source, `${field}.source`);
  text(d.description, `${field}.description`);
  assert(d.source.length < 30_000, `${field}.source length`);
  // Constrain the authoring language; no links, embedded markup, directives or styling.
  assert(
    /^\s*(?:graph|flowchart|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram)\b/u.test(
      d.source,
    ),
    `${field}.diagram family`,
  );
  assert(
    !/<(?:[a-z!/])|&|%%|(?:^|\n)\s*(?:click|link|classDef|style|linkStyle)\b|\b(?:https?|javascript|data):/iu.test(
      d.source,
    ),
    `${field}.unsafe Mermaid markup`,
  );
};

export const validateStatusHistory = function validateStatusHistory(
  d,
  field,
  { known, assert, text, list, refs },
) {
  text(d.context, field);
  list(d.samples, field);
  assert(d.samples.length <= 1000, `${field}.size`);
  let previous = -Infinity;

  for (const sample of d.samples) {
    text(sample.at, `${field}.at`);
    const t = Date.parse(sample.at);
    assert(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(sample.at) &&
        Number.isFinite(t) &&
        new Date(t).toISOString() ===
          sample.at.replace(/Z$/u, sample.at.includes(".") ? "Z" : ".000Z") &&
        t > previous,
      `${field}: samples need increasing UTC timestamps`,
    );
    previous = t;
    assert(["healthy", "degraded", "down", "unknown"].includes(sample.status), `${field}.status`);
    text(sample.note, `${field}.note`, true);
    refs(sample.sourceIds, known, `${field}.sourceIds`);
  }
};

export const validateV2 = function validateV2(report) {
  assertField(Object.hasOwn(templates, report.reportType), "reportType");
  assertField(Object.hasOwn(profiles, report.domainProfile), "domainProfile");

  if (report.readerStatus === undefined) {
    checkText(report.nextAction, "nextAction");
  }
};

export const validateDecoration = function validateDecoration(section) {
  if (section.icon !== undefined) {
    assertField(Object.hasOwn(icons, section.icon), "section.icon");
  }

  if (section.details !== undefined) {
    checkList(section.details, "section.details", true);

    for (const d of section.details) {
      checkText(d.title, "detail.title");
      checkList(d.items, "detail.items");

      for (const item of d.items) {
        checkText(item, "detail.item");
      }
    }
  }
};
