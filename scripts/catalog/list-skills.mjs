import { walkFiles } from "../lib/source-walk.mjs";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const root = process.cwd();
const { values } = parseArgs({ options: { incubator: { type: "boolean" } } });
const skillsDir = values.incubator
  ? path.join(root, "incubator", "skills")
  : path.join(root, "skills");

function parseFrontmatter(file) {
  const text = fs.readFileSync(file, "utf8");
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return null;

  const data = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i === -1) continue;
    const key = line.slice(0, i).trim();
    const value = line
      .slice(i + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    data[key] = value;
  }

  return data;
}

for (const file of walkFiles(
  skillsDir,
  (candidate) => path.basename(candidate) === "SKILL.md",
).sort()) {
  const fm = parseFrontmatter(file);
  const rel = path.relative(root, file);
  console.log(
    `${fm?.name ?? "(missing name)"}\t${rel}\t${fm?.description ?? "(missing description)"}`,
  );
}
