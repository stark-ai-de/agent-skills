import { chartDomain } from "./report-chart-domain.mjs";

const coordinateTypes = new Set(["line", "scatter"]);

const validateWaterfall = function validateWaterfall(rows, field, { assert, finite }) {
  let running = 0;

  for (const [index, row] of rows.entries()) {
    const [{ value }] = row.values;

    finite(value, `${field}: waterfall cannot infer missing contributions`);
    assert(["start", "delta", "total"].includes(row.role), `${field}.role`);
    assert(index !== 0 || row.role === "start", `${field}: first row is start`);
    assert(index === 0 || row.role !== "start", `${field}: only one start`);

    if (row.role === "total") {
      assert(
        Math.abs(running - value) <= 1e-9 * Math.max(1, Math.abs(value)),
        `${field}: total disagrees with contributions`,
      );
    } else {
      running = row.role === "start" ? value : running + value;
    }

    finite(running, `${field}.cumulative value`);
  }

  assert(rows.at(-1).role === "total", `${field}: last row is total`);
};

const validateRowValues = function validateRowValues(
  row,
  index,
  { field, known, states, seriesLength },
  tools,
) {
  const { assert, text, list, finite, refs } = tools;

  text(row.label, `${field}.row.label`);
  list(row.values, `${field}.values`);
  assert(row.values.length === seriesLength, `${field}.values: each series required`);

  for (const [column, cell] of row.values.entries()) {
    assert(cell && states.includes(cell.state), `${field}.${index}.${column}.state`);

    if (cell.value !== null) {
      finite(cell.value, `${field}.${index}.${column}.value`);
    }

    if (cell.state === "unknown") {
      assert(cell.value === null, `${field}: unknown is null`);
    }

    text(cell.note, `${field}.note`, true);
    refs(cell.sourceIds, known, `${field}.sourceIds`);
  }
};

const validateRows = function validateRows(chart, context, tools) {
  const { assert, finite } = tools;
  const { field } = context;
  const coordinate = coordinateTypes.has(chart.type);

  for (const [index, row] of chart.rows.entries()) {
    validateRowValues(row, index, { ...context, seriesLength: chart.series.length }, tools);

    if (coordinate) {
      finite(row.x, `${field}.x`);

      if (chart.type === "line" && index) {
        assert(row.x > chart.rows[index - 1].x, `${field}: line x must increase`);
      }
    }
  }
};

const validateSpans = function validateSpans(chart, field, finite) {
  const { lo, hi } = chartDomain({ rows: chart.rows });
  finite(hi - lo, `${field}.scale span`);

  if (coordinateTypes.has(chart.type)) {
    const coordinates = chart.rows.map((row) => row.x);

    finite(Math.max(...coordinates) - Math.min(...coordinates), `${field}.x span`);
  }

  if (chart.type === "stacked-bar") {
    const domain = chartDomain(chart);

    finite(domain.hi - domain.lo, `${field}.stacked span`);
  }
};

const validateChartDefinition = function validateChartDefinition(
  chart,
  { field, types },
  { assert, text, list, unique },
) {
  assert(types.includes(chart.type), `${field}.type`);
  text(chart.unit, `${field}.unit`, true);
  text(chart.context, `${field}.context`);
  assert(["higher", "lower", "none"].includes(chart.direction), `${field}.direction`);
  list(chart.series, `${field}.series`);
  unique(chart.series, field);

  for (const series of chart.series) {
    text(series.label, field);
  }

  list(chart.rows, `${field}.rows`);
  unique(chart.rows, field);
  assert(chart.rows.length <= 500 && chart.series.length <= 20, `${field}.size`);

  if (["before-after", "actual-target"].includes(chart.type)) {
    assert(chart.series.length === 2, `${field}: requires two ordered series`);
  }

  if (chart.type === "waterfall") {
    assert(chart.series.length === 1, `${field}: waterfall requires one series`);
  }

  if (coordinateTypes.has(chart.type)) {
    text(chart.xUnit, `${field}.xUnit`, true);
  }
};

export const validateChart = function validateChart(chart, context, tools) {
  validateChartDefinition(chart, context, tools);
  validateRows(chart, context, tools);
  validateSpans(chart, context.field, tools.finite);

  if (chart.type === "waterfall") {
    validateWaterfall(chart.rows, context.field, tools);
  }
};
