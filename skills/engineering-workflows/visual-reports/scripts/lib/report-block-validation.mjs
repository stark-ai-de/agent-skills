import { validateRasterDataUrl } from "./report-image-validation.mjs";

const isText = (value) => Object.getPrototypeOf(value ?? false) === String.prototype;

const isScalar = (value) =>
  isText(value) || Number.isFinite(value) || [true, false].includes(value);

const validateCell = function validateCell(
  cell,
  { assert, number, object, refs, text, known, states },
) {
  object(cell, "comparison cell");
  assert(states.includes(cell.state), "Invalid evidence state");
  assert(cell.value === null || isScalar(cell.value), "Invalid comparison value");

  if (Number.isFinite(cell.value)) {
    number(cell.value, "comparison value");
  }

  if (cell.state === "unknown") {
    assert(cell.value === null, "Unknown is null, never zero");
  }

  text(cell.note, "cell.note", true);
  refs(cell.sourceIds, known);
};

const validators = new Map([
  [
    "text",
    (d, { strings }) => {
      strings(d.paragraphs, "paragraphs");
    },
  ],
  [
    "table",
    (d, { assert, ids, list, number, object, text }) => {
      list(d.columns, "columns");
      const columns = ids(d.columns, "columns");

      for (const c of d.columns) {
        text(c.label, "column.label");
      }

      list(d.rows, "rows", true);
      ids(d.rows, "rows");

      for (const r of d.rows) {
        object(r.cells, "cells");
        assert(
          Object.keys(r.cells).length === columns.size,
          "Table must supply every column exactly once",
        );

        for (const key of columns) {
          const v = r.cells[key];
          assert(v === null || isScalar(v), "Table cell must be scalar or null");

          if (Number.isFinite(v)) {
            number(v, "cell");
          }
        }
      }
    },
  ],
  [
    "comparison",
    (d, { assert, ids, list, number, object, refs, text, known, states }) => {
      list(d.options, "options");
      const options = ids(d.options, "options");

      for (const o of d.options) {
        text(o.label, "option.label");
        text(o.note, "option.note", true);
      }

      list(d.criteria, "criteria");
      ids(d.criteria, "criteria");

      for (const c of d.criteria) {
        text(c.label, "criterion.label");
        text(c.unit, "criterion.unit", true);
        text(c.context, "criterion.context");
        assert(["higher", "lower", "none"].includes(c.direction), "Invalid direction");
        object(c.values, "values");
        assert(
          Object.keys(c.values).length === options.size,
          "Each criterion must include all options; missing is explicit null/unknown",
        );

        for (const id of options) {
          const cell = c.values[id];
          validateCell(cell, { assert, number, object, refs, text, known, states });
        }
      }
    },
  ],
  [
    "code",
    (d, { list, strings, text }) => {
      list(d.blocks, "code blocks");

      for (const b of d.blocks) {
        text(b.label, "code label");
        text(b.code, "code", true);
        strings(b.notes, "notes", true);
      }
    },
  ],
  [
    "diff",
    (d, { strings, text }) => {
      text(d.before, "before", true);
      text(d.after, "after", true);
      strings(d.notes, "notes", true);
    },
  ],
  [
    "graph",
    (d, { assert, ids, list, number, text }) => {
      list(d.nodes, "nodes");
      const nodes = ids(d.nodes, "nodes");

      for (const n of d.nodes) {
        text(n.label, "node.label");
        number(n.x, "node.x", 0, 10_000);
        number(n.y, "node.y", 0, 10_000);
      }

      list(d.edges, "edges", true);

      for (const e of d.edges) {
        assert(nodes.has(e.from) && nodes.has(e.to), "Unknown graph endpoint");
        text(e.label, "edge.label");
      }
    },
  ],
  [
    "timeline",
    (d, { assert, date, ids, list, number, text, schemaVersion }) => {
      list(d.tasks, "tasks");
      const tasks = ids(d.tasks, "tasks");

      for (const t of d.tasks) {
        text(t.label, "task.label");
        text(t.owner, "task.owner");
        assert(
          date(t.start, `task.${t.id}.start`) <= date(t.end, `task.${t.id}.end`),
          "End before start",
        );

        if (t.progress !== null || schemaVersion !== 2) {
          number(t.progress, "task.progress", 0, 100);
        }
      }

      const precision = new Set(
        d.tasks.flatMap((t) => [t.start, t.end]).map((value) => value.includes("T")),
      );

      assert(
        precision.size === 1,
        "timeline: do not mix calendar dates and UTC timestamps on one axis",
      );
      list(d.dependencies, "dependencies", true);

      for (const e of d.dependencies) {
        assert(tasks.has(e.from) && tasks.has(e.to), "Unknown dependency");
      }
    },
  ],
  [
    "steps",
    (d, { list, text }) => {
      list(d.items, "steps");

      for (const s of d.items) {
        for (const key of ["label", "action", "success", "recovery"]) {
          text(s[key], key);
        }
      }
    },
  ],
  [
    "metrics",
    (d, { assert, list, number, text, states }) => {
      list(d.items, "metrics");

      for (const m of d.items) {
        text(m.label, "metric.label");
        text(m.unit, "unit", true);
        text(m.context, "context");
        assert(states.includes(m.state), "Invalid metric state");

        if (m.value !== null) {
          number(m.value, "metric.value");
        }

        if (m.state === "unknown") {
          assert(m.value === null, "Unknown metric is null");
        }
      }
    },
  ],
  [
    "figure",
    (d, { assert, text }) => {
      text(d.alt, "alt");
      text(d.caption, "caption");
      assert(
        isText(d.src) && d.src.length <= 2_800_000,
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
  [
    "slides",
    (d, { ids, list, strings, text }) => {
      list(d.slides, "slides");
      ids(d.slides, "slides");

      for (const s of d.slides) {
        text(s.title, "slide.title");
        text(s.text, "slide.text");
        strings(s.caveats, "slide.caveats", true);
      }
    },
  ],
  [
    "board",
    (d, { assert, ids, list, strings, text }) => {
      strings(d.columns, "columns");
      assert(new Set(d.columns).size === d.columns.length, "Duplicate board column");
      list(d.cards, "cards", true);
      ids(d.cards, "cards");

      for (const c of d.cards) {
        for (const k of ["label", "priority", "description"]) {
          text(c[k], k);
        }

        assert(d.columns.includes(c.column), "Unknown board column");
      }
    },
  ],
  [
    "flags",
    (d, { assert, ids, list, number, text }) => {
      list(d.flags, "flags");
      ids(d.flags, "flags");

      for (const f of d.flags) {
        text(f.label, "flag.label");
        text(f.scope, "flag.scope");
        assert([true, false].includes(f.enabled), "Flag enabled must be boolean");
        number(f.rollout, "rollout", 0, 100);
      }
    },
  ],
  [
    "prompt",
    (d, { assert, number, text }) => {
      text(d.system, "system", true);
      text(d.user, "user", true);
      number(d.temperature, "temperature", 0, 2);
      number(d.maxTokens, "maxTokens", 1, 100_000);
      assert(Number.isInteger(d.maxTokens), "maxTokens must be integer");
    },
  ],
  [
    "fileTree",
    (d, { assert, list, text }) => {
      list(d.entries, "entries");

      for (const e of d.entries) {
        text(e.path, "path");
        text(e.role, "role");
        assert(
          ["added", "changed", "moved", "deleted", "context"].includes(e.status),
          "Invalid file status",
        );

        if (e.status === "moved") {
          text(e.from, "moved.from");
        }
      }
    },
  ],
]);

export const validateBasicBlock = function validateBasicBlock(section, context) {
  validators.get(section.kind)?.(section.data, context);
};
