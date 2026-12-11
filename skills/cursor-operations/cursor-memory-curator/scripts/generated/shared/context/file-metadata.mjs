import { readText } from "../common/read-only-files.mjs";

const frontmatterEntry = function frontmatterEntry(line) {
  const trimmed = line.trim();
  const separatorIndex = trimmed.indexOf(":");

  if (!trimmed || trimmed.startsWith("#") || separatorIndex === -1) {
    return null;
  }

  return [
    trimmed.slice(0, separatorIndex).trim(),
    trimmed
      .slice(separatorIndex + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, ""),
  ];
};

export const readFrontmatter = function readFrontmatter(file, keys) {
  const match = readText(file)?.match(/^---\r?\n(?<body>[\s\S]*?)\r?\n---/u);

  if (!match) {
    return null;
  }

  const data = {};

  for (const line of match.groups.body.split(/\r?\n/u)) {
    const entry = frontmatterEntry(line);

    if (entry) {
      const [key, value] = entry;
      data[key] = value;
    }
  }

  return Object.fromEntries(keys.map((key) => [key, data[key] ?? null]));
};
