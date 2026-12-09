const stackedDomain = function stackedDomain(rows) {
  let lo = 0;
  let hi = 0;

  for (const row of rows) {
    let negative = 0;
    let positive = 0;

    for (const { value } of row.values) {
      negative += Math.min(0, value ?? 0);
      positive += Math.max(0, value ?? 0);
    }

    lo = Math.min(lo, negative);
    hi = Math.max(hi, positive);
  }

  return { lo, hi };
};

const waterfallDomain = function waterfallDomain(rows) {
  let running = 0;
  const ranges = [];

  for (const row of rows) {
    const [{ value }] = row.values;
    const delta = row.role === "delta";
    const from = delta ? running : 0;

    running = delta ? running + value : value;
    ranges.push([from, running]);
  }

  const endpoints = ranges.flat();

  return { lo: Math.min(0, ...endpoints), hi: Math.max(0, ...endpoints), ranges };
};

export const chartDomain = function chartDomain({ type, rows }) {
  if (type === "stacked-bar") {
    return stackedDomain(rows);
  }

  if (type === "waterfall") {
    return waterfallDomain(rows);
  }

  let lo = 0;
  let hi = 0;

  for (const row of rows) {
    for (const { value } of row.values) {
      if (value !== null) {
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
    }
  }

  return { lo, hi };
};
