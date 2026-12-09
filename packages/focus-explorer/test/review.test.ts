import assert from "node:assert/strict";
import test from "node:test";
import { blindOrder, parseBatch } from "../src/review";
import { complete, eligible } from "../src/review-quality";

const revisions = new Map([
  ["a", "1"],
  ["b", "2"],
]);

const batch = {
  version: 1,
  caseId: "example",
  prompt: "Question",
  context: "",
  model: "model",
  effort: "medium",
  tools: ["shell"],
  sample: 1,
  runs: [
    { tree: "a", revision: "1", answer: "First" },
    { tree: "b", revision: "2", answer: "Second" },
  ],
};

test("imports a matched batch and rejects stale or duplicate variants", () => {
  assert.deepEqual(parseBatch(JSON.stringify(batch), revisions), batch);
  const runs = [batch.runs[0], { ...batch.runs[1], revision: "1" }];
  assert.throws(() => parseBatch(JSON.stringify({ ...batch, runs }), revisions));
  assert.throws(() =>
    parseBatch(JSON.stringify({ ...batch, runs: [runs[0], runs[0]] }), revisions),
  );
  assert.throws(() => parseBatch(JSON.stringify({ ...batch, model: "" }), revisions));
});

test("blind order is a permutation and readability requires all quality checks", () => {
  assert.deepEqual(
    blindOrder(3, () => 0),
    [1, 2, 0],
  );
  assert.equal(complete({ task: true, format: true }), false);
  assert.equal(eligible({ task: true, format: true, evidence: true }), true);
  assert.equal(eligible({ task: true, format: false, evidence: true }), false);
});
