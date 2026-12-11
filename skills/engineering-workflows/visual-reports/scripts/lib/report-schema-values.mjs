import { EXTRA_KINDS } from "./blocks-v2.mjs";
import { reportFields } from "./report-field-validation.mjs";

const { text, assert } = reportFields;

export const KINDS = Object.freeze([
  "text",
  "table",
  "comparison",
  "code",
  "diff",
  "graph",
  "timeline",
  "steps",
  "metrics",
  "figure",
  "variants",
  "motion",
  "prototype",
  "slides",
  "board",
  "flags",
  "prompt",
  "fileTree",
  ...EXTRA_KINDS,
]);

export const STATES = Object.freeze([
  "measured",
  "documented",
  "partial",
  "absent",
  "unknown",
  "planned",
  "assumed",
  "editorial",
  "fictional",
]);

export const safeUrl = function safeUrl(value) {
  try {
    const url = new URL(value);

    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
};

export const date = function date(value, field = "timeline date") {
  text(value, field);
  const calendar = /^\d{4}-\d{2}-\d{2}$/u.test(value);
  const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(value);
  const parsed = Date.parse(value);
  assert(
    (calendar || instant) &&
      Number.isFinite(parsed) &&
      (calendar
        ? new Date(parsed).toISOString().slice(0, 10) === value
        : new Date(parsed).toISOString() ===
          value.replace(/Z$/u, value.includes(".") ? "Z" : ".000Z")),
    `${field}: Invalid ISO calendar date or UTC timestamp`,
  );

  return parsed;
};
