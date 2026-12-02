import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_OPTIONS, parseReaderInput } from "../src/contracts.ts";

test("applies exact defaults without changing source bytes", () => {
  const parsed = parseReaderInput({ markdown: "a\r\nü" });
  assert.deepEqual(parsed, { markdown: "a\r\nü", options: DEFAULT_OPTIONS });
});

test("rejects unknown keys at both object levels", () => {
  assert.throws(
    () => parseReaderInput({ markdown: "x", url: "https://example.test" }),
    /unknown/iu,
  );
  assert.throws(
    () => parseReaderInput({ markdown: "x", options: { enabled: true, extra: 1 } }),
    /unknown/iu,
  );
});

test("validates option bounds and exact UTF-8 byte limit", () => {
  assert.throws(
    () => parseReaderInput({ markdown: "x", options: { prefixRatio: Number.NaN } }),
    /options/iu,
  );
  assert.throws(
    () => parseReaderInput({ markdown: "x", options: { minWordLength: 1 } }),
    /options/iu,
  );
  assert.doesNotThrow(() => parseReaderInput({ markdown: "a".repeat(256 * 1024) }));
  assert.throws(() => parseReaderInput({ markdown: "ü".repeat(128 * 1024 + 1) }), /large/iu);
});
