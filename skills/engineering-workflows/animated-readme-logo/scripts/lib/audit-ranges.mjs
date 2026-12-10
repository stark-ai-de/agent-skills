export const mergeRanges = function mergeRanges(ranges) {
  const sorted = ranges
    .filter(([start, end]) => end > start)
    .toSorted((left, right) => left[0] - right[0] || left[1] - right[1]);

  const merged = [];

  for (const range of sorted) {
    const previous = merged.at(-1);

    if (previous && range[0] <= previous[1]) {
      previous[1] = Math.max(previous[1], range[1]);
    } else {
      merged.push([...range]);
    }
  }

  return merged;
};

export const indexInRanges = function indexInRanges(index, ranges) {
  let low = 0;
  let high = ranges.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const [start, end] = ranges[middle];

    if (index < start) {
      high = middle - 1;
    } else if (index >= end) {
      low = middle + 1;
    } else {
      return true;
    }
  }

  return false;
};
