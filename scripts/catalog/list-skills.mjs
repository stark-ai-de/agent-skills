import { walkFiles } from "../lib/source-walk.mjs";
import { isMainModule } from "../lib/cli-entry.mjs";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { load } from "js-yaml";

const frontmatterPattern = /^---\r?\n(?<yaml>[\s\S]*?)\r?\n---(?:\r?\n|$)/u;

const parseFrontmatter = function parseFrontmatter(file) {
  const text = fs.readFileSync(file, "utf-8");
  const match = text.match(frontmatterPattern);

  if (!match) {
    return {};
  }

  let data;

  try {
    data = load(match.groups.yaml);
  } catch {
    return {};
  }

  return data !== null && typeof data === "object" && !Array.isArray(data) ? data : {};
};

const textValue = function textValue(value, fallback) {
  if (typeof value === "string" && value.trim() !== "") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return fallback;
};

export const parseOptions = function parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      incubator: { type: "boolean" },
      json: { type: "boolean" },
      category: { type: "string" },
      query: { type: "string" },
    },
  });

  return {
    category: values.category ?? "",
    incubator: values.incubator ?? false,
    json: values.json ?? false,
    query: values.query ?? "",
  };
};

export const listSkills = function listSkills({
  root = process.cwd(),
  incubator = false,
  category = "",
  query = "",
} = {}) {
  const skillsDir = incubator ? path.join(root, "incubator", "skills") : path.join(root, "skills");
  const catalog = incubator ? "incubator" : "public";
  const categoryFilter = category.trim().toLowerCase();
  const queryTerms = query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  const records = [];

  for (const file of walkFiles(
    skillsDir,
    (candidate) => path.basename(candidate) === "SKILL.md",
  ).toSorted()) {
    const fm = parseFrontmatter(file);
    const rel = path.relative(root, file).split(path.sep).join("/");
    const skillCategory = path.relative(skillsDir, file).split(path.sep)[0] ?? "";
    const record = {
      catalog,
      category: skillCategory,
      description: textValue(fm.description, "(missing description)"),
      name: textValue(fm.name, "(missing name)"),
      path: rel,
      version: fm.metadata?.version == null ? null : textValue(fm.metadata.version, null),
    };

    if (categoryFilter && record.category.toLowerCase() !== categoryFilter) {
      continue;
    }

    const searchable = `${record.name} ${record.description} ${record.category}`.toLowerCase();

    if (queryTerms.length && !queryTerms.every((term) => searchable.includes(term))) {
      continue;
    }

    records.push(record);
  }

  return records;
};

export const renderSkills = function renderSkills(records, json) {
  return json
    ? JSON.stringify(records, null, 2)
    : records.map((record) => `${record.name}\t${record.path}\t${record.description}`).join("\n");
};

const main = function main() {
  let options;

  try {
    options = parseOptions(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;

    return;
  }

  const output = renderSkills(listSkills({ ...options, root: process.cwd() }), options.json);

  if (output) {
    process.stdout.write(`${output}\n`);
  }
};

if (isMainModule(import.meta.url)) {
  main();
}
