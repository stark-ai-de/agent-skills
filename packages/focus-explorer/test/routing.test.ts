import assert from "node:assert/strict";
import test from "node:test";
import { evaluate, firstDifference, validateTree } from "../src/routing";
import { defaults } from "../src/facts";
import { cases } from "../src/cases";
import { trees } from "../src/trees";

test("all four graphs are valid and data-only reorder changes precedence", () => {
  for (const tree of trees) {
    validateTree(tree);
  }

  const facts = { ...defaults, short: true, detail: true };
  const earlier = evaluate(trees[1], facts);
  const combined = evaluate(trees[3], facts);
  assert.equal(earlier.outcome, "caveman");
  assert.equal(combined.outcome, "detail");
  assert.notEqual(firstDifference(earlier, combined), undefined);
});

test("graph validation rejects dangling targets, cycles and unreachable rules", () => {
  const [tree] = trees;

  for (const yes of ["missing", tree.start]) {
    const rules = tree.rules.map((rule) => (rule.id === tree.start ? { ...rule, yes } : rule));
    assert.throws(() => validateTree({ ...tree, rules }));
  }

  assert.throws(() => validateTree({ ...tree, start: "@normal" }), /Unreachable/u);
});

test("protects the destination format, models distinct Reader requests and scoped preferences", () => {
  const [tree] = trees;
  const facts = { ...defaults, bionic: "on", ponytail: "ultra", coding: true };
  assert.equal(evaluate(tree, { ...facts, format: "exact" }).bionic, false);
  assert.equal(evaluate(tree, { ...facts, intent: "reader" }).outcome, "reader");
  assert.equal(evaluate(tree, { ...facts, intent: "reader-text" }).outcome, "reader-text");
  const handoff = evaluate(tree, { ...facts, audience: "agent", profile: "megacave" });
  assert.equal(handoff.profile, "megacave");
  assert.equal(handoff.bionic, false);
  assert.equal(handoff.ponytail, "ultra");
});

test("combined draft covers all development and verification case pairs", () => {
  const combined = trees.at(-1);

  assert.ok(combined);
  assert.equal(cases.filter(({ phase }) => phase === "development").length, 16);
  assert.equal(cases.filter(({ phase }) => phase === "verification").length, 8);

  for (const entry of cases) {
    assert.equal(
      evaluate(combined, { ...defaults, ...entry.facts }).profile,
      entry.expected,
      entry.id,
    );
  }
});
