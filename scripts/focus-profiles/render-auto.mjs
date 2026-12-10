import assert from "node:assert/strict";
import { connections, revision } from "./auto-tree.ts";
import { steps } from "./auto-steps.ts";

const start = "start";
const terminal = new Set(["done", "clarify"]);
const normalize = (text) => text.replaceAll(/\s+/gu, " ").trim();

const collectBranches = (nodes, edges) => {
  const known = new Set();
  const outgoing = new Map(Object.keys(nodes).map((id) => [id, []]));

  for (const edge of edges) {
    const { from, to, label } = edge;
    const id = `${from}:${to}`;

    assert.ok(outgoing.has(from) && outgoing.has(to) && !known.has(id), `Invalid Auto edge: ${id}`);
    assert.equal(
      Boolean(label.de.trim()),
      Boolean(label.en.trim()),
      `Auto edge needs both locale labels: ${id}`,
    );

    known.add(id);
    outgoing.get(from).push(edge);
  }

  return outgoing;
};

const checkNode = (node, id, branches) => {
  assert.ok(
    node.label.de.trim() && node.label.en.trim(),
    `Auto node needs both locale labels: ${id}`,
  );
  assert.notEqual(
    terminal.has(id),
    branches.length > 0,
    `Invalid Auto terminal or dead end: ${id}`,
  );

  if (branches.length > 1) {
    assert.ok(
      branches.every(({ condition, label }) => condition.trim() && label.en.trim()),
      `Auto choice needs a label and condition for every branch: ${id}`,
    );
  }

  if (node.kind === "step") {
    assert.ok(node.action.trim(), `Auto step needs an action: ${id}`);
  }
};

const checkReachability = (outgoing) => {
  const visiting = new Set();
  const visited = new Set();

  const visit = (id) => {
    assert.ok(!visiting.has(id), `Unexpected Auto cycle at: ${id}`);

    if (visited.has(id)) {
      return;
    }

    visiting.add(id);

    for (const { to } of outgoing.get(id)) {
      if (id !== "correct" || to !== "verify") {
        visit(to);
      }
    }

    visiting.delete(id);
    visited.add(id);
  };

  visit(start);
  assert.equal(visited.size, outgoing.size, "Auto has unreachable nodes");
};

export const validateAutoTree = (nodes = steps, edges = connections) => {
  const outgoing = collectBranches(nodes, edges);

  assert.ok(outgoing.has(start), "Auto needs a start node");
  assert.ok(
    outgoing.get("correct")?.some(({ to }) => to === "verify"),
    "Auto needs a correction loop",
  );

  for (const [id, node] of Object.entries(nodes)) {
    checkNode(node, id, outgoing.get(id));
  }

  checkReachability(outgoing);

  return outgoing;
};

const renderStep = ([id, branches]) => {
  const { action, label } = steps[id];
  const lines = ["", `#### \`${id}\` · ${normalize(label.en)}`, ""];

  if (action) {
    lines.push(action, ...(branches.length ? [""] : []));
  }

  for (const { to, condition } of branches) {
    lines.push(condition ? `- ${condition} Go to \`${to}\`.` : `- Go to \`${to}\`.`);
  }

  return lines;
};

export const renderAutoTree = () => {
  const outgoing = validateAutoTree();
  const intro = `Follow Auto tree revision ${revision} starting at \`${start}\`. Use the conditions, regardless of display order. Apply at most one output profile per part. Ponytail guides implementation separately. Higher-priority safety, exact payloads and destination contracts apply throughout.`;

  return [intro, ...[...outgoing].flatMap(renderStep)].join("\n");
};

const startMarker = "<!-- BEGIN GENERATED FOCUS AUTO -->";
const endMarker = "<!-- END GENERATED FOCUS AUTO -->";

export const renderAutoSection = (skill) => {
  const sides = skill.split(startMarker);
  assert.equal(sides.length, 2, "Expected one generated Focus Auto start marker");

  const [before, content] = sides;
  const parts = content.split(endMarker);
  assert.equal(parts.length, 2, "Expected one generated Focus Auto end marker after its start");
  assert.ok(!before.includes(endMarker), "Unexpected Focus Auto end marker before its start");

  return `${before}${startMarker}\n\n${renderAutoTree()}\n\n${endMarker}${parts[1]}`;
};
