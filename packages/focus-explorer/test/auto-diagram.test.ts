import assert from "node:assert/strict";
import test from "node:test";
import { connections } from "../src/auto/connections";
import { examples, highlightedResults } from "../src/auto/examples";
import { edgeSelected, initialPath, pathThrough, pathVia } from "../src/auto/path";
import { edgeId } from "../src/auto/ports";
import { isStepId, steps } from "../src/auto/steps";
import { layoutDiagram } from "../tooling/auto-layout";

test("every proposal node can be reached from Auto with real directed connections", () => {
  const ordinary = initialPath();

  assert.ok(ordinary.includes("standard"));
  assert.ok(!ordinary.includes("normal"));

  for (const id of Object.keys(steps).filter(isStepId)) {
    const route = pathThrough(ordinary, id);

    assert.ok(route.includes(id), id);

    for (const [index, to] of route.slice(1).entries()) {
      assert.ok(
        connections.some((edge) => edge.from === route[index] && edge.to === to),
        to,
      );
    }
  }
});

test("path choices distinguish both clarification routes and allow rechecking a correction", () => {
  const ordinary = initialPath();
  const early = pathVia(ordinary, "audience", "clarify");
  const late = pathVia(ordinary, "verify", "clarify");
  const repaired = pathVia(ordinary, "verify", "correct");
  const scopeQuestion = pathVia(ordinary, "ponytailUltra", "clarify");
  const lengthQuestion = pathVia(ordinary, "requirement", "clarify");

  assert.ok(edgeSelected(early, "audience", "clarify"));
  assert.ok(!early.includes("verify"));
  assert.ok(edgeSelected(late, "verify", "clarify"));
  assert.ok(edgeSelected(scopeQuestion, "ponytailUltra", "clarify"));
  assert.ok(!scopeQuestion.includes("task"));
  assert.ok(edgeSelected(lengthQuestion, "requirement", "clarify"));
  assert.ok(!lengthQuestion.includes("verify"));
  assert.ok(edgeSelected(repaired, "correct", "verify"));
  assert.equal(repaired.at(-1), "done");
  assert.deepEqual(pathVia(repaired, "verify", "correct"), repaired);
});

test("ELK yields repeatable geometry for every rendered node, connection and label", async () => {
  const first = await layoutDiagram();
  const second = await layoutDiagram();

  const verifier = first.nodes.find(({ id }) => id === "verify");
  const correction = first.nodes.find(({ id }) => id === "correct");

  assert.ok(verifier && correction && correction.x > verifier.x);
  assert.deepEqual(first, second);
  assert.deepEqual(new Set(first.nodes.map(({ id }) => id)), new Set(Object.keys(steps)));
  assert.deepEqual(
    new Set(first.edges.map(({ id }) => id)),
    new Set(connections.map(({ from, to }) => edgeId(from, to))),
  );
  assert.ok(first.edges.some(({ path }) => path.includes("C")));

  for (const { path, x, y } of first.edges) {
    assert.ok(path.startsWith("M") && !path.includes("NaN"));
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
  }
});

test("ELK recomputes ports and routes when a branch is removed", async () => {
  const withoutReader = connections.filter(
    ({ from, to }) =>
      from !== "reading" && to !== "reading" && !["reader", "markdown"].includes(from),
  );

  const graph = await layoutDiagram(withoutReader);

  assert.equal(graph.edges.length, withoutReader.length);
  assert.ok(!graph.nodes.some(({ id }) => id === "reading"));
  assert.ok(graph.edges.every(({ path }) => path.startsWith("M")));
});

test("each Ponytail level feeds the regular output decision", () => {
  const ordinary = initialPath();
  const levels = ["ponytailLite", "ponytailFull", "ponytailUltra"] as const;

  assert.ok(edgeSelected(ordinary, "coding", "task"));

  for (const level of levels) {
    const route = pathThrough(ordinary, level);
    const exactOutput = pathVia(route, "task", "exact");

    assert.ok(edgeSelected(exactOutput, "coding", "ponytail"));
    assert.ok(edgeSelected(exactOutput, "ponytail", level));
    assert.ok(edgeSelected(exactOutput, level, "task"));
    assert.ok(edgeSelected(exactOutput, "task", "exact"));
    assert.equal(exactOutput.at(-1), "done");
  }
});

test("every example follows the diagram and highlights its intended output or coding strategy", () => {
  for (const { id, route } of examples) {
    assert.equal(route[0], "start");
    assert.equal(route.at(-1), "done");
    assert.ok(highlightedResults(route).includes(id), id);

    for (const [index, to] of route.slice(1).entries()) {
      assert.ok(
        connections.some(({ from, to: target }) => from === route[index] && target === to),
        `${id}: ${route[index]} → ${to}`,
      );
    }
  }
});
