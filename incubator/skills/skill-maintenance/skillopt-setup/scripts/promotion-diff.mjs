const logicalLines = function logicalLines(text) {
  const normalized = String(text || "").replaceAll("\r\n", "\n");
  const trimmed = normalized.endsWith("\n") ? normalized.slice(0, -1) : normalized;

  return trimmed ? trimmed.split("\n") : [];
};

const commonLineCounts = function commonLineCounts(before, after) {
  const counts = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0),
  );

  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      counts[i][j] =
        before[i] === after[j]
          ? counts[i + 1][j + 1] + 1
          : Math.max(counts[i + 1][j], counts[i][j + 1]);
    }
  }

  return counts;
};

export const simpleDiff = function simpleDiff(before, after) {
  const a = logicalLines(before);
  const b = logicalLines(after);
  const counts = commonLineCounts(a, b);
  const lines = [];
  let i = 0;
  let j = 0;

  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      lines.push(` ${a[i]}`);
      i += 1;
      j += 1;
    } else if (j < b.length && (i >= a.length || counts[i][j + 1] >= counts[i + 1][j])) {
      lines.push(`+${b[j]}`);
      j += 1;
    } else {
      lines.push(`-${a[i]}`);
      i += 1;
    }
  }

  return lines.join("\n");
};

export const changeStats = function changeStats(before, after) {
  const beforeLines = logicalLines(before);
  const afterLines = logicalLines(after);
  const [[unchanged]] = commonLineCounts(beforeLines, afterLines);

  return {
    added_lines: afterLines.length - unchanged,
    removed_lines: beforeLines.length - unchanged,
    net_lines: afterLines.length - beforeLines.length,
    before_lines: beforeLines.length,
    after_lines: afterLines.length,
    char_delta: after.length - before.length,
  };
};

const signed = function signed(value) {
  return value > 0 ? `+${value}` : String(value);
};

export const formatChangeStats = function formatChangeStats(stats) {
  return `+${stats.added_lines} / -${stats.removed_lines} lines (net ${signed(stats.net_lines)}), chars ${signed(stats.char_delta)}`;
};
