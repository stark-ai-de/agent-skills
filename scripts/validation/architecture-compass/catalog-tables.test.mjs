import assert from "node:assert/strict";
import fs from "node:fs";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { PUBLIC_ARCHITECTURE_ADR_IDS } from "../../lib/architecture-compass-inventory.mjs";

const references = "skills/engineering-workflows/architecture-compass/references";
const catalog = fs.readFileSync(`${references}/adr-catalog.md`, "utf-8");
const parsed = unified().use(remarkParse).use(remarkGfm).parse(catalog);

const headingKey = (node) =>
  node.children[0].value.toLowerCase().replaceAll(" and ", "-").replaceAll(" ", "-");

const checkRow = (row, scope, category) => {
  const id = row.children[0].children[0].value;
  const status = row.children[1].children[0].value;
  const links = row.children.slice(5).map((cell) => cell.children[0]?.url);
  const stem = links[0]?.replace(/\.short\.md$/u, "");

  assert.match(stem, /^ac-adr-\d{3}-[a-z0-9-]+$/u);
  assert.ok(stem.startsWith(`${id.toLowerCase()}-`), `${id} must link to its own triplet`);
  assert.deepEqual(
    links,
    ["short", "long", "guide"].map((variant) => `${stem}.${variant}.md`),
    `${id} must expose all three variants in order`,
  );

  const canonical = fs.readFileSync(`${references}/${links[1]}`, "utf-8").split(/\r?\n/u);

  for (const field of [`Scope: ${scope}`, `Category: ${category}`, `Status: ${status}`]) {
    assert.ok(canonical.includes(field), `${id} catalog conflicts with Long for ${field}`);
  }

  return id;
};

// Inspect rendered tables in document order so detached rows and misrouted decisions fail.
const ids = [];
let scope;
let category;

for (const node of parsed.children) {
  if (node.type === "heading" && node.depth === 2) {
    scope = headingKey(node);
    category = undefined;
  } else if (node.type === "heading" && node.depth === 3) {
    category = headingKey(node);
  } else if (node.type === "table" && node.children[0].children.length === 8) {
    for (const row of node.children.slice(1)) {
      ids.push(checkRow(row, scope, category));
    }
  }
}

const expected = PUBLIC_ARCHITECTURE_ADR_IDS.map((id) => `AC-ADR-${String(id).padStart(3, "0")}`);

assert.deepEqual(ids.toSorted(), expected, "Each public ADR must have one rendered catalog row");
