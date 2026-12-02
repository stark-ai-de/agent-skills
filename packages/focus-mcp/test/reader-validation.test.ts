import assert from "node:assert/strict";
import test from "node:test";
import { parseBridgeInput, parseBridgeResult } from "../src/reader/validation.ts";

test("accepts only complete strict Reader bridge input", () => {
  assert.deepEqual(parseBridgeInput({ markdown: "source" }), { markdown: "source" });
  assert.equal(parseBridgeInput({ markdown: "source", hidden: "transcript" }), undefined);
  assert.equal(parseBridgeInput({ markdown: 42 }), undefined);
  assert.equal(parseBridgeInput({ markdown: "x", options: { prefixRatio: 2 } }), undefined);
  assert.equal(parseBridgeInput({ markdown: "ü".repeat(128 * 1024 + 1) }), undefined);
});

test("rejects malformed or hostile structured results before hydration", () => {
  const valid = {
    schemaVersion: 1,
    ok: true,
    markdown: "**safe**",
    options: { enabled: true, prefixRatio: 0.5, minWordLength: 3 },
    changed: true,
    inputBytes: 4,
    outputBytes: 10,
    formatterVersion: "0.1.0",
    serviceVersion: "0.1.0",
  };

  assert.deepEqual(parseBridgeResult(valid), valid);
  assert.equal(parseBridgeResult({ ...valid, ok: false, error: { code: "busy" } }), undefined);
  assert.equal(
    parseBridgeResult({ ...valid, options: { ...valid.options, extra: true } }),
    undefined,
  );
  assert.equal(parseBridgeResult({ ...valid, skippedReason: "execute-this" }), undefined);
});
