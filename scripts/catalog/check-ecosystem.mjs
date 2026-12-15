import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { readEcosystem, relations, validateGraph } from "./ecosystem.mjs";
import { parseMermaid } from "beautiful-mermaid";
import { renderGraph, overview } from "./ecosystem-docs.mjs";

const nodes = readEcosystem(process.cwd());
const output = "docs/architecture/README.md";
const [first] = nodes;

assert.throws(() => validateGraph([first, first]), /Duplicate/u);

assert.throws(
  () => validateGraph([{ ...first, uses: { runtime: ["missing"] } }]),
  /Bad reference/u,
);

assert.throws(() => validateGraph([{ ...first, uses: { build: [first.id] } }]), /Bad reference/u);

for (const url of [
  "https://github.com/stark-ai-de/private",
  "https://localhost/",
  "https://github.com/servrox/code-quality?key=secret",
]) {
  assert.throws(() => validateGraph([{ ...first, url }]), /Invalid ecosystem/u);
}

const graph = parseMermaid(renderGraph(nodes).join("\n"));

assert.deepEqual(new Set(graph.nodes.keys()), new Set(nodes.map(({ id }) => `n_${id}`)));

// Counts alone cannot detect a swapped consumer, a reversed arrow or a lost CI label.
const expectedEdges = nodes.flatMap(({ id, uses }) =>
  Object.entries(uses).flatMap(([kind, inputs]) =>
    inputs.map((input) => `n_${input}|${relations[kind]}|n_${id}`),
  ),
);

const verifyEdges = (edges) => {
  const actual = edges.map(({ source, target, label, hasArrowStart, hasArrowEnd }) => {
    assert.ok(hasArrowEnd && !hasArrowStart, "Expected a dependency-to-consumer arrow");

    return `${source}|${label}|${target}`;
  });

  assert.deepEqual(actual.toSorted(), expectedEdges.toSorted());
};

verifyEdges(graph.edges);

const [edge, ...rest] = graph.edges;

assert.throws(
  () => verifyEdges([{ ...edge, target: edge.source, source: edge.target }, ...rest]),
  assert.AssertionError,
);

assert.throws(() => verifyEdges([{ ...edge, label: "unknown" }, ...rest]), assert.AssertionError);

const expected = overview(nodes);

if (process.argv.includes("--write")) {
  writeFileSync(output, expected);
} else {
  assert.ok(
    readFileSync(output, "utf-8") === expected,
    "Ecosystem overview is stale. Run pnpm run sync:ecosystem.",
  );
}

console.log(
  `Verified ${nodes.length} ecosystem entries and ${expectedEdges.length} directed relationships.`,
);
