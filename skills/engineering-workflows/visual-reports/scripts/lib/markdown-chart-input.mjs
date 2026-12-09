const chartRow = function chartRow(node, row, { groups, series }, { error, numeric }) {
  const existing = groups.get(row.id);

  if (existing) {
    if (
      existing.label !== row.label ||
      (row.x !== undefined && existing.x !== numeric(node, row.x)) ||
      existing.role !== row.role
    ) {
      error(node, `inconsistent row metadata for ${row.id}`);
    }

    return existing;
  }

  const group = {
    id: row.id,
    label: row.label,
    values: Array.from({ length: series.length }, () => null),
  };

  if (row.x !== undefined) {
    group.x = numeric(node, row.x);
  }

  if (row.role !== undefined) {
    group.role = row.role;
  }

  groups.set(row.id, group);

  return group;
};

const groupChartRows = function groupChartRows(node, rows, series, { error, numeric, ids }) {
  const groups = new Map();

  for (const r of rows) {
    const group = chartRow(node, r, { groups, series }, { error, numeric });
    const si = series.findIndex((v) => v.id === r.series);

    if (si === -1 || group.values[si]) {
      error(node, `unknown or duplicate series ${r.series} for ${r.id}`);
    }

    group.values[si] = {
      value: numeric(node, r.value),
      state: r.state,
      sourceIds: ids(r.sources),
      note: r.note,
    };
  }

  for (const group of groups.values()) {
    if (group.values.includes(null)) {
      error(node, `missing series for ${group.id}; provide explicit null/unknown`);
    }
  }

  return groups;
};

export const parseChartDirective = function parseChartDirective(
  node,
  a,
  { error, table, columns, numeric, ids },
) {
  // Long-form table keeps evidence at each value. Series labels are explicit.
  const rows = table(node);
  columns(
    node,
    rows,
    ["id", "label", "series", "value", "state", "sources", "note", "x", "role"],
    ["id", "label", "series", "value", "state", "sources", "note"],
  );

  if (!a.series) {
    error(node, "series attribute required: id:Label,id:Label");
  }

  const series = a.series.split(",").map((item) => {
    const split = item.indexOf(":");

    if (split < 1) {
      error(node, "series needs id:Label");
    }

    return { id: item.slice(0, split).trim(), label: item.slice(split + 1).trim() };
  });

  const groups = groupChartRows(node, rows, series, { error, numeric, ids });

  const data = {
    type: a.type,
    unit: a.unit,
    context: a.context,
    direction: a.direction,
    series,
    rows: [...groups.values()],
  };

  if (a.xUnit !== undefined) {
    data.xUnit = a.xUnit;
  }

  return data;
};
