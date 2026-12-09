import { validateSvg } from "./report-svg-validation.mjs";
import { validateDiagram, validateStatusHistory } from "./report-extra-validation.mjs";
import { validateChart } from "./report-chart-validation.mjs";
// Original data visualizations. SPDX-License-Identifier: Apache-2.0
import { validateLogo } from "./report-image-validation.mjs";

export const EXTRA_KINDS = ["bullets", "diagram", "chart", "statusHistory", "logo"];

export const CHART_TYPES = [
  "bar",
  "stacked-bar",
  "line",
  "scatter",
  "heatmap",
  "before-after",
  "actual-target",
  "waterfall",
];

const states = [
  "measured",
  "documented",
  "partial",
  "absent",
  "unknown",
  "planned",
  "assumed",
  "editorial",
  "fictional",
];

const assert = (ok, field) => {
  if (!ok) {
    throw new TypeError(`${field}: invalid or missing value`);
  }
};

const text = (v, field, empty = false) =>
  assert(Object.getPrototypeOf(v ?? false) === String.prototype && (empty || v.trim()), field);

const list = (v, field, empty = false) => assert(Array.isArray(v) && (empty || v.length), field);
const finite = (v, field) => assert(Number.isFinite(v), field);

const refs = (v, known, field) => {
  list(v, field, true);

  for (const id of v) {
    assert(known.has(id), `${field}: unknown source ${id}`);
  }
};

const unique = function unique(rows, field) {
  const seen = new Set();

  for (const row of rows) {
    assert(/^[a-z][a-z0-9-]*$/u.test(row.id) && !seen.has(row.id), `${field}.id`);
    seen.add(row.id);
  }
};

export const validateExtra = function validateExtra(s, known) {
  const d = s.data;
  const field = `sections.${s.id}.${s.kind}`;

  switch (s.kind) {
    case "bullets": {
      list(d.items, field);

      for (const item of d.items) {
        text(item, field);
      }

      break;
    }

    case "diagram": {
      validateDiagram(d, field, { assert, text });
      break;
    }

    case "chart": {
      validateChart(
        d,
        { field, known, states, types: CHART_TYPES },
        { assert, text, list, unique, finite, refs },
      );
      break;
    }

    case "statusHistory": {
      validateStatusHistory(d, field, { known, assert, text, list, refs });
      break;
    }

    case "logo": {
      validateLogo(d, field, { assert, text, validateSvg });
      break;
    }

    default: {
      break;
    }
  }
};
