import { esc, sourceLinks } from "./report-html-primitives.mjs";
import { validateSvg } from "./report-svg-validation.mjs";
import { renderChart } from "./report-html-chart.mjs";
import { renderOfflineMermaidSvg } from "../../assets/vendor/generator.mjs";

export const renderDiagram = function renderDiagram({ id, data: d }) {
  const svg = renderOfflineMermaidSvg(d.source, {
    bg: "#202124",
    fg: "#e7e7e5",
    accent: "#a9d9cf",
    font: "system-ui",
  });

  validateSvg(svg);

  return `<figure><img class="structure-diagram" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}" alt="${esc(d.description)}"><figcaption>${esc(d.description)}</figcaption></figure><details id="diagram-source-${id}"><summary>Diagramm als Text</summary><pre>${esc(d.source)}</pre></details>`;
};

export const renderStatusHistory = function renderStatusHistory(d, sources) {
  const known = d.samples.filter((v) => v.status !== "unknown").length;
  const healthy = d.samples.filter((v) => v.status === "healthy").length;

  return `<p>${esc(d.context)}</p><p><strong>${healthy} / ${known} bekannte Stichproben gesund${known ? ` (${Math.round((healthy / known) * 1000) / 10}%)` : ""}</strong>; ${d.samples.length - known} unbekannt. Keine zeitgewichtete Verfügbarkeit.</p><div class="status-strip" aria-hidden="true">${d.samples.map((v) => `<span class="sample-${v.status}" title="${esc(`${v.at}: ${v.status}`)}">${{ healthy: "✓", degraded: "~", down: "×", unknown: "?" }[v.status]}</span>`).join("")}</div><div class="scroll" tabindex="0"><table><thead><tr><th scope="col">Zeit (UTC)</th><th scope="col">Zustand</th><th scope="col">Beleg</th></tr></thead><tbody>${d.samples.map((v) => `<tr><th scope="row">${esc(v.at)}</th><td data-label="Zustand">${esc(v.status)}</td><td data-label="Beleg">${esc(v.note)} ${sourceLinks(v.sourceIds, sources)}</td></tr>`).join("")}</tbody></table></div>`;
};

const assert = (ok, field) => {
  if (!ok) {
    throw new TypeError(`${field}: invalid or missing value`);
  }
};

const bulletList = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;

export const renderExtra = function renderExtra(s, sources = []) {
  const d = s.data;

  if (s.kind === "bullets") {
    return bulletList(d.items);
  }

  if (s.kind === "diagram") {
    return renderDiagram(s);
  }

  if (s.kind === "chart") {
    return renderChart(d, sources, { esc, sourceLinks, assert });
  }

  if (s.kind === "statusHistory") {
    return renderStatusHistory(d, sources);
  }

  if (s.kind === "logo") {
    return `<figure class="product-logo"><img src="${esc(d.src)}" alt="${esc(d.alt)}"><figcaption>${esc(d.label)} · <a href="${esc(d.identityUrl)}">Produkt</a> · <a href="${esc(d.sourceUrl)}">Bildquelle</a>${d.licenseUrl ? ` · <a href="${esc(d.licenseUrl)}">Lizenz</a>` : ""}</figcaption></figure>`;
  }

  throw new TypeError(`Unsupported block ${s.kind}`);
};
