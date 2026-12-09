import assert from "node:assert/strict";
import test from "node:test";
import { blindOrder, LegacyBatchError, parseBatch } from "../src/review";
import { complete, eligible } from "../src/review-quality";

const revisions = new Map([
  ["a", "1"],
  ["b", "2"],
]);

const selected = { caseId: "example", prompt: "Question" };

const metadata = {
  ...selected,
  context: "Synthetic evidence",
  model: "model",
  effort: "medium",
  tools: ["shell", "read"],
};

const batch = {
  version: 2,
  sample: 1,
  runs: [
    { ...metadata, tree: "a", revision: "1", answer: "First" },
    { ...metadata, tools: ["read", "shell"], tree: "b", revision: "2", answer: "Second" },
  ],
};

const parse = (input: typeof batch | { version: 1 }) =>
  parseBatch(JSON.stringify(input), revisions, selected);

const changeSecondRun = (change: Partial<(typeof batch.runs)[number]>) => ({
  ...batch,
  runs: [batch.runs[0], { ...batch.runs[1], ...change }],
});

test("imports a matched batch and rejects stale or duplicate variants", () => {
  assert.deepEqual(parse(batch), batch);
  assert.throws(() => parse(changeSecondRun({ revision: "1" })), /variant IDs or revisions/u);
  assert.throws(() => parse(changeSecondRun({ tree: "a", revision: "1" })), /Duplicate/u);
});

test("rejects a different case or exact prompt even if all runs declare the same values", () => {
  for (const change of [{ caseId: "unknown" }, { prompt: "Question " }]) {
    const runs = batch.runs.map((run) => ({ ...run, ...change }));

    assert.throws(() => parse({ ...batch, runs }), /selected case and prompt/u);
  }
});

test("rejects mismatched run conditions", () => {
  for (const change of [
    { context: "" },
    { model: "other" },
    { effort: "low" },
    { tools: ["read"] },
  ]) {
    assert.throws(() => parse(changeSecondRun(change)), /settings do not match/u);
  }
});

test("rejects whitespace-only required fields and legacy input", () => {
  for (const change of [{ answer: " " }, { prompt: " " }, { model: " " }, { tools: [" "] }]) {
    assert.throws(() => parse(changeSecondRun(change)));
  }

  assert.throws(() => parse({ version: 1 }), LegacyBatchError);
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
