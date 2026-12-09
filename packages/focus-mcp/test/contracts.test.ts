import assert from "node:assert/strict";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { parseReaderInput, readerInputSchema, readerOutputSchema } from "../src/input-contract.ts";
import { DEFAULT_OPTIONS } from "../src/reader-options.ts";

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

test("exported Reader schemas enforce both discrimination branches and their nested fields", () => {
  const ajv = new Ajv2020({ strict: false });
  const validInput = ajv.compile(readerInputSchema);
  const validResult = ajv.compile(readerOutputSchema);
  const error = { code: "busy", message: "Try again.", retryAfterMs: 1000 };
  assert.ok(validInput({ markdown: "copied text" }));
  assert.equal(validInput({ markdown: "", options: { extra: true } }), false);
  assert.ok(validResult({ schemaVersion: 1, ok: false, error }));
  assert.equal(validResult({ schemaVersion: 1, ok: true }), false);
  assert.equal(validResult({ schemaVersion: 1, ok: true, error }), false);
  assert.equal(
    validResult({ schemaVersion: 1, ok: false, error: { ...error, retryAfterMs: -1 } }),
    false,
  );
});
