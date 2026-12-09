import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const walk = function walk(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full));
    }

    if (entry.isFile() && entry.name === "SKILL.md") {
      files.push(full);
    }
  }

  return files;
};

const parseFrontmatter = function parseFrontmatter(file) {
  const text = fs.readFileSync(file, "utf-8");
  const match = text.match(/^---\n(?<frontmatter>[\s\S]*?)\n---/u);

  if (!match) {
    return null;
  }

  const data = {};

  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) {
      continue;
    }

    const i = line.indexOf(":");

    if (i === -1) {
      continue;
    }

    const key = line.slice(0, i).trim();

    const value = line
      .slice(i + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, "");

    data[key] = value;
  }

  return data;
};

const root = process.cwd();
const { values } = parseArgs({ options: { incubator: { type: "boolean" } } });

const skillsDir = values.incubator
  ? path.join(root, "incubator", "skills")
  : path.join(root, "skills");

for (const file of walk(skillsDir).toSorted()) {
  const fm = parseFrontmatter(file);
  const rel = path.relative(root, file);
  console.log(
    `${fm?.name ?? "(missing name)"}\t${rel}\t${fm?.description ?? "(missing description)"}`,
  );
}
