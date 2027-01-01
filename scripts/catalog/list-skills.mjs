import { walkFiles } from "../lib/source-walk.mjs";
import { isMainModule } from "../lib/cli-entry.mjs";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { load } from "js-yaml";
import Ajv2020 from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const isMapping = ajv.compile({ type: "object" });
const isText = ajv.compile({ type: "string" });
const isNumber = ajv.compile({ type: "number" });
const isBoolean = ajv.compile({ type: "boolean" });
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

  return isMapping(data) ? data : {};
};

const textValue = function textValue(value, fallback) {
  if (isText(value) && value.trim() !== "") {
    return value;
  }

  if (isNumber(value) || isBoolean(value)) {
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

const toRecord = function toRecord(file, { catalog, root, skillsDir }) {
  const fm = parseFrontmatter(file);
  const relativePath = path.relative(root, file).split(path.sep).join("/");
  const category = path.relative(skillsDir, file).split(path.sep)[0] ?? "";

  return {
    catalog,
    category,
    description: textValue(fm.description, "(missing description)"),
    name: textValue(fm.name, "(missing name)"),
    path: relativePath,
    version: textValue(fm.metadata?.version, null),
  };
};

const matchesFilters = function matchesFilters(record, categoryFilter, queryTerms) {
  if (categoryFilter && record.category.toLowerCase() !== categoryFilter) {
    return false;
  }

  if (queryTerms.length === 0) {
    return true;
  }

  const searchable = `${record.name} ${record.description} ${record.category}`.toLowerCase();

  return queryTerms.every((term) => searchable.includes(term));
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
  const context = { catalog, root, skillsDir };

  return walkFiles(skillsDir, (candidate) => path.basename(candidate) === "SKILL.md")
    .toSorted()
    .map((file) => toRecord(file, context))
    .filter((record) => matchesFilters(record, categoryFilter, queryTerms));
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
