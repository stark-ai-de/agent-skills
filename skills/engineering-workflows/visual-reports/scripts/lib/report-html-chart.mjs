import { renderRowChart } from "./report-chart-rows.mjs";
import { chartDomain } from "./report-chart-domain.mjs";
import { renderCoordinateChart, renderHeatmap } from "./report-chart-layouts.mjs";

const palette = ["#a9d9cf", "#d5c394", "#b8b6df", "#e6b0b0", "#acc9e7"];
const fmt = (v) => (v === null ? "Unbekannt" : String(v));

const dataTable = function dataTable(d, sources, { esc, sourceLinks }) {
  const unit = esc(d.unit);

  return `<div class="scroll" role="region" tabindex="0" aria-label="Genaue Diagrammwerte"><table><thead><tr><th scope="col">Beobachtung</th>${d.xUnit === undefined ? "" : `<th scope="col">x (${esc(d.xUnit)})</th>`}${d.series.map((s) => `<th scope="col">${esc(s.label)} (${unit})</th>`).join("")}</tr></thead><tbody>${d.rows.map((r) => `<tr><th scope="row">${esc(r.label)}${r.role ? ` · ${esc(r.role)}` : ""}</th>${d.xUnit === undefined ? "" : `<td data-label="x (${esc(d.xUnit)})">${r.x}</td>`}${r.values.map((v, i) => `<td data-label="${esc(d.series[i].label)} (${unit})">${esc(fmt(v.value))}<small>${esc(v.state)}${v.note ? ` · ${esc(v.note)}` : ""} ${sourceLinks(v.sourceIds, sources)}</small></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
};

const line = ([x1, y1], [x2, y2], extra = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra}/>`;

const chartSvg = function chartSvg(d, { esc, assert }) {
  const { lo, hi, ranges } = chartDomain(d);

  const left = 160;
  const right = 710;
  const width = 760;
  const plot = right - left;

  assert(Number.isFinite(hi - lo), "Chart scale overflow");

  const span = hi - lo || 1;
  const scale = (x) => left + ((x - lo) / span) * plot;
  const txt = (x, y, value, extra = "") => `<text x="${x}" y="${y}" ${extra}>${esc(value)}</text>`;

  let body;
  let height;

  if (["line", "scatter"].includes(d.type)) {
    ({ body, height } = renderCoordinateChart(d, { lo, hi, span }, { palette, txt, line, esc }));
  } else if (d.type === "heatmap") {
    ({ body, height } = renderHeatmap(d, { lo, hi, span, left, plot }, { palette, txt }));
  } else {
    ({ body, height } = renderRowChart(
      d,
      { ranges, lo, hi, left, right },
      { palette, txt, line, scale, esc, fmt },
    ));
  }

  return `<svg class="data-chart" role="img" aria-label="${esc(d.context)}; genaue Werte in der folgenden Tabelle" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
};

export const renderChart = function renderChart(d, sources, tools) {
  const { esc } = tools;

  return `<p>${esc(d.context)} · Einheit: ${esc(d.unit)} · Bewertungsrichtung: ${{ higher: "höher ist besser", lower: "niedriger ist besser", none: "ohne Bewertung" }[d.direction]}</p><ul class="chart-legend">${d.series.map((v, i) => `<li><span style="background:${palette[i % 5]}" aria-hidden="true"></span>${esc(v.label)}</li>`).join("")}</ul><div class="scroll" role="region" tabindex="0" aria-label="Diagramm, horizontal scrollbar">${chartSvg(d, tools)}</div>${dataTable(d, sources, tools)}`;
};
