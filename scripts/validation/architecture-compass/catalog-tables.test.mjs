import assert from "node:assert/strict";
import fs from "node:fs";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { PUBLIC_ARCHITECTURE_ADR_IDS } from "../../lib/architecture-compass-inventory.mjs";

// A detached row can still contain valid Markdown links while disappearing from the table.
const catalog = fs.readFileSync(
  "skills/engineering-workflows/architecture-compass/references/adr-catalog.md",
  "utf-8",
);

const parsed = unified().use(remarkParse).use(remarkGfm).parse(catalog);

const rows = parsed.children
  .filter((node) => node.type === "table" && node.children[0].children.length === 8)
  .flatMap((table) => table.children.slice(1));

const ids = rows.map((row) => row.children[0].children[0]?.value);
const expected = PUBLIC_ARCHITECTURE_ADR_IDS.map((id) => `AC-ADR-${String(id).padStart(3, "0")}`);

assert.deepEqual(ids.toSorted(), expected, "Each public ADR must have one rendered catalog row");

for (const row of rows) {
  const id = row.children[0].children[0].value;
  const links = row.children.slice(5).map((cell) => cell.children[0]?.url);
  const stem = links[0]?.replace(/\.short\.md$/u, "");

  assert.ok(stem?.startsWith(`${id.toLowerCase()}-`), `${id} must link to its own triplet`);
  assert.deepEqual(
    links,
    ["short", "long", "guide"].map((variant) => `${stem}.${variant}.md`),
    `${id} must expose all three variants in order`,
  );
}
