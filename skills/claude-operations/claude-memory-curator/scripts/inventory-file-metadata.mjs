import fs from "node:fs";

export const formatBytes = function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${unitIndex === 0 ? value : value.toFixed(1)}${units[unitIndex]}`;
};

const parseFields = function parseFields(body) {
  const data = {};

  for (const line of body.split(/\r?\n/u)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf(":");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();

    const value = trimmed
      .slice(separatorIndex + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, "");

    data[key] = value;
  }

  return data;
};

export const parseFrontmatter = function parseFrontmatter(file) {
  let text;

  try {
    text = fs.readFileSync(file, "utf-8");
  } catch {
    return null;
  }

  const match = text.match(/^---\r?\n(?<body>[\s\S]*?)\r?\n---/u);

  if (!match) {
    return null;
  }

  const data = parseFields(match.groups.body);

  return {
    paths: data.paths ?? null,
  };
};
