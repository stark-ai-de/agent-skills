import { esc as escape, sourceLinks } from "./report-html-primitives.mjs";

export const table = function table(d) {
  return `<div class="toolbar js-only"><label>Suchen <input type="search" data-search></label><output data-result-count aria-live="polite">${d.rows.length} / ${d.rows.length}</output></div><div class="scroll" role="region" tabindex="0" aria-label="Datentabelle"><table><thead><tr>${d.columns.map((c, i) => `<th scope="col">${escape(c.label)} <button class="js-only" data-sort="${i}" aria-label="${escape(c.label)} sortieren">↕</button></th>`).join("")}</tr></thead><tbody>${d.rows.map((r) => `<tr>${d.columns.map((c) => `<td data-label="${escape(c.label)}" data-value="${escape(r.cells[c.id])}">${r.cells[c.id] === null ? "Unbekannt" : escape(r.cells[c.id])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
};

const comparisonBar = function comparisonBar(value, lo, range) {
  if (value === null) {
    return '<span class="missing" aria-hidden="true"></span>';
  }

  return Number.isFinite(value)
    ? `<div class="track" aria-hidden="true"><span class="zero" style="left:${((0 - lo) / range) * 100}%"></span><span class="bar" style="margin-left:${((Math.min(0, value) - lo) / range) * 100}%;width:${(Math.abs(value) / range) * 100}%"></span></div>`
    : "";
};

export const comparison = function comparison(d, sources) {
  const controls = `<div class="js-only"><fieldset><legend>Optionen</legend>${d.options.map((o) => `<label><input type="checkbox" checked data-option-toggle value="${escape(o.id)}">${escape(o.label)}</label>`).join("")}</fieldset><fieldset><legend>Kriterien / Kennzahlen</legend>${d.criteria.map((c) => `<label><input type="checkbox" checked data-criterion-toggle value="${escape(c.id)}">${escape(c.label)}</label>`).join("")}</fieldset></div>`;

  const rows = d.criteria
    .map((c) => {
      const numeric = Object.values(c.values).flatMap(({ value }) =>
        Number.isFinite(value) ? [value] : [],
      );

      const lo = Math.min(0, ...numeric);
      const hi = Math.max(0, ...numeric);
      const range = hi - lo || 1;

      const cells = d.options
        .map((o) => {
          const v = c.values[o.id];
          const chart = comparisonBar(v.value, lo, range);

          return `<td data-option="${escape(o.id)}" data-label="${escape(o.note ? `${o.label} · ${o.note}` : o.label)}"><span class="value">${v.value === null ? "Unbekannt" : escape(v.value)} ${escape(c.unit)}</span>${chart}<span class="state">${escape(v.state)}</span><small>${escape(v.note)} ${sourceLinks(v.sourceIds, sources)}</small></td>`;
        })
        .join("");

      return `<tr data-criterion="${escape(c.id)}"><th scope="row">${escape(c.label)}<small>${escape(c.context)} · ${escape(c.direction)}${numeric.length ? ` · gemeinsame Skala ${lo} … ${hi} ${escape(c.unit)}` : ""}</small></th>${cells}</tr>`;
    })
    .join("");

  return `${controls}<div class="scroll" role="region" tabindex="0" aria-label="Gemeinsamer Vergleich"><table class="comparison"><thead><tr><th scope="col">Kriterium</th>${d.options.map((o) => `<th scope="col" data-option="${escape(o.id)}">${escape(o.label)}<small>${escape(o.note)}</small></th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
};

export const graph = function graph(d, id) {
  const width = Math.max(...d.nodes.map((n) => n.x)) + 200;
  const height = Math.max(...d.nodes.map((n) => n.y)) + 95;

  const edges = d.edges
    .map((e) => {
      const a = d.nodes.find((n) => n.id === e.from);
      const b = d.nodes.find((n) => n.id === e.to);

      return `<line x1="${a.x + 85}" y1="${a.y + 42}" x2="${b.x + 85}" y2="${b.y + 12}" marker-end="url(#arrow-${id})"/><text x="${(a.x + b.x) / 2 + 92}" y="${(a.y + b.y) / 2 + 20}">${escape(e.label)}</text>`;
    })
    .join("");

  return `<svg class="diagram" role="img" aria-label="${escape(id)} – beschriftete Beziehungen; Textdarstellung folgt" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"><defs><marker id="arrow-${id}" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><polygon points="0 0, 7 3, 0 6"/></marker></defs>${edges}${d.nodes.map((n) => `<rect x="${n.x}" y="${n.y}" width="170" height="44" rx="3"/><text x="${n.x + 8}" y="${n.y + 27}">${escape(n.label)}</text>`).join("")}</svg><p>${d.nodes.map((n) => `${escape(n.id)}: ${escape(n.label)}`).join(" · ")}</p>${d.edges.map((e) => `<p>${escape(e.from)} → ${escape(e.to)}: ${escape(e.label)}</p>`).join("")}`;
};
