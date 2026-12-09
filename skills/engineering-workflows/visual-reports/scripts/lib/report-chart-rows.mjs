const renderWaterfallRow = function renderWaterfallRow(data, row, range, { rect, palette }) {
  const [{ value }] = row.values;
  const unfavorable = data.direction === "lower" ? value > 0 : value < 0;

  const color =
    row.role === "delta" && data.direction !== "none" && unfavorable ? palette[3] : palette[0];

  return rect(...range, 0, { color, caption: `${row.label}: ${value}` });
};

const renderBeforeAfter = function renderBeforeAfter(data, row, y, { scale, line, palette, esc }) {
  const values = row.values.map(({ value }) => value);
  const [before, after] = values;

  let body =
    before !== null && after !== null ? line([scale(before), y + 6], [scale(after), y + 6]) : "";

  for (const [index, value] of [before, after].entries()) {
    if (value !== null) {
      body += `<circle cx="${scale(value)}" cy="${y + 6}" r="${index ? 6 : 4}" fill="${palette[index]}"><title>${esc(data.series[index].label)}: ${value}</title></circle>`;
    }
  }

  return body;
};

const renderActualTarget = function renderActualTarget(
  data,
  row,
  { y, left },
  { rect, scale, line, palette, txt, fmt },
) {
  const [actual, target] = row.values.map(({ value }) => value);

  let body =
    actual === null ? "" : rect(0, actual, 0, { color: palette[0], caption: `Ist: ${actual}` });

  if (target !== null) {
    body += line(
      [scale(target), y - 6],
      [scale(target), y + 21],
      'style="stroke:#d5c394;stroke-width:3"',
    );
  }

  return `${body}${txt(left, y + 37, `Ist ${fmt(actual)} / Ziel ${fmt(target)} ${data.unit}`)}`;
};

const renderBars = function renderBars(data, row, { y, right }, { rect, palette, txt }) {
  const totals = { negative: 0, positive: 0 };
  let body = "";

  for (const [index, { value }] of row.values.entries()) {
    const { label } = data.series[index];

    if (value === null) {
      body += txt(right, y + 10 + index * 15, `? ${label}`, 'text-anchor="end"');
      continue;
    }

    const side = value < 0 ? "negative" : "positive";
    const from = data.type === "stacked-bar" ? totals[side] : 0;
    const offset = data.type === "bar" ? index * 21 : 0;

    body += rect(from, from + value, offset, {
      color: palette[index % 5],
      caption: `${label}: ${value}`,
    });
    totals[side] += value;
  }

  return body;
};

const rowPlot = function rowPlot(data, row, geometry, tools) {
  const { range, y } = geometry;

  if (range) {
    return renderWaterfallRow(data, row, range, tools);
  }

  if (data.type === "before-after") {
    return renderBeforeAfter(data, row, y, tools);
  }

  if (data.type === "actual-target") {
    return renderActualTarget(data, row, geometry, tools);
  }

  return renderBars(data, row, geometry, tools);
};

export const renderRowChart = function renderRowChart(
  data,
  { ranges, lo, hi, left, right },
  tools,
) {
  const { txt, line, scale, esc, fmt } = tools;
  const rowHeight = Math.max(55, data.type === "bar" ? data.series.length * 21 + 14 : 55);
  const height = data.rows.length * rowHeight + 65;
  let body = `${txt(left, 23, `${lo} ${data.unit}`)}${txt(right, 23, `${hi} ${data.unit}`, 'text-anchor="end"')}`;

  body += line([scale(0), 30], [scale(0), height - 15], 'stroke-dasharray="4 4"');

  for (const [index, row] of data.rows.entries()) {
    const y = 48 + index * rowHeight;

    const rect = (from, to, offset, { color, caption }) =>
      `<rect x="${Math.min(scale(from), scale(to))}" y="${y + offset}" width="${Math.max(1, Math.abs(scale(to) - scale(from)))}" height="13" fill="${color}"><title>${esc(caption)}</title></rect>`;

    body += txt(5, y + 9, row.label);
    body += rowPlot(data, row, { y, left, right, range: ranges?.[index] }, { ...tools, rect });

    if (["before-after", "waterfall"].includes(data.type)) {
      body += txt(
        left,
        y + 35,
        `${row.values.map(({ value }) => fmt(value)).join(" → ")} ${data.unit}`,
      );
    }
  }

  return { body, height };
};
