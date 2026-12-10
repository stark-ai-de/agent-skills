import { validateRasterDataUrl } from "./report-image-validation.mjs";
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

export const visualBlockValidators = [
  [
    "figure",
    (d, { assert, text }) => {
      text(d.alt, "alt");
      text(d.caption, "caption");
      assert(
        Object.getPrototypeOf(d.src ?? false) === String.prototype && d.src.length <= 2_800_000,
        "Only reviewed embedded raster images are accepted; use graph for generated SVG",
      );
      validateRasterDataUrl(d.src, "figure.src");
    },
  ],
  [
    "variants",
    (d, { assert, list, number, text }) => {
      list(d.items, "variants");

      for (const v of d.items) {
        text(v.label, "variant.label");
        text(v.text, "variant.text");
        text(v.status, "variant.status");
        assert(["neutral", "mint", "gold"].includes(v.tone), "Invalid tone");
        number(v.progress, "progress", 0, 100);
      }
    },
  ],
  [
    "motion",
    (d, { assert, number }) => {
      number(d.distance, "distance", 0, 250);
      number(d.duration, "duration", 100, 5000);
      assert(
        ["linear", "ease", "ease-in", "ease-out", "ease-in-out"].includes(d.easing),
        "Invalid easing",
      );
    },
  ],
  [
    "prototype",
    (d, { assert, list, strings, text }) => {
      strings(d.states, "states");
      assert(
        new Set(d.states).size === d.states.length && d.states.includes(d.initial),
        "Invalid state list/initial state",
      );
      list(d.transitions, "transitions");

      for (const t of d.transitions) {
        assert(d.states.includes(t.from) && d.states.includes(t.to), "Unknown transition state");
        text(t.label, "transition.label");
      }
    },
  ],
];
