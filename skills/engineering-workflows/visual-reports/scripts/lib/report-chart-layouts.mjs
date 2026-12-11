const renderSeries = function renderSeries(d, { si, series, x, y }, { palette, line, esc }) {
  let body = "";

  let previous = null;

  for (const r of d.rows) {
    const { value } = r.values[si];

    if (value === null) {
      previous = null;
      continue;
    }

    if (previous && d.type === "line") {
      body += line(previous, [x(r.x), y(value)], `style="stroke:${palette[si % 5]}"`);
    }

    body += `<circle cx="${x(r.x)}" cy="${y(value)}" r="${3 + (si % 3)}" fill="${palette[si % 5]}"><title>${esc(`${series.label}: ${r.label}, ${r.x}, ${value} ${d.unit}`)}</title></circle>`;
    previous = [x(r.x), y(value)];
  }

  return body;
};

export const renderCoordinateChart = function renderCoordinateChart(
  d,
  { lo, hi, span },
  { palette, txt, line, esc },
) {
  const height = 290;
  let body = "";

  const xmin = Math.min(...d.rows.map((r) => r.x));
  const xmax = Math.max(...d.rows.map((r) => r.x));
  const xspan = xmax - xmin || 1;

  const x = (n) => 65 + ((n - xmin) / xspan) * 630;
  const y = (n) => 235 - ((n - lo) / span) * 195;

  body += line([65, y(0)], [695, y(0)], 'stroke-dasharray="4 4"');
  body +=
    txt(8, 40, hi) +
    txt(8, 238, lo) +
    txt(65, 270, `${xmin} ${d.xUnit}`) +
    txt(695, 270, `${xmax} ${d.xUnit}`, 'text-anchor="end"');

  for (const [si, series] of d.series.entries()) {
    body += renderSeries(d, { si, series, x, y }, { palette, line, esc });
  }

  return { body, height };
};

const heatmapCell = function heatmapCell(value, { x, w, ri, lo, span }, { palette, txt }) {
  return `<rect x="${x}" y="${42 + ri * 45}" width="${w}" height="35" fill="${value === null ? "#494b50" : palette[0]}" fill-opacity="${value === null ? 1 : 0.18 + (0.82 * (value - lo)) / span}"/>${txt(
    x + w / 2,
    64 + ri * 45,
    value === null ? "?" : value,
    'text-anchor="middle" style="fill:#fff;paint-order:stroke;stroke:#202124;stroke-width:3px"',
  )}`;
};

export const renderHeatmap = function renderHeatmap(
  d,
  { lo, hi, span, left, plot },
  { palette, txt },
) {
  const height = 65 + d.rows.length * 45;
  let body = "";

  for (const [ri, r] of d.rows.entries()) {
    body += txt(5, 62 + ri * 45, r.label);

    for (const [si, v] of r.values.entries()) {
      const x = left + (si * plot) / d.series.length;
      const w = plot / d.series.length - 4;

      body += heatmapCell(v.value, { x, w, ri, lo, span }, { palette, txt });
    }
  }

  for (const [i, s] of d.series.entries()) {
    body += txt(left + (i * plot) / d.series.length, 25, s.label);
  }

  body += txt(left, height - 5, `Skala ${lo} … ${hi} ${d.unit}; ? unbekannt`);

  return { body, height };
};
