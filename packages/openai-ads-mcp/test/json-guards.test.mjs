import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitize } from "../src/ads-client.mjs";
import { withinDepth } from "../src/http-body.mjs";

test("JSON traversal preserves literal keys and redacts their nested credentials", () => {
  const input = JSON.parse(
    '{"__proto__":{"password":"fixture"},"constructor":{"apiKey":"fixture"},"toString":{"token":"fixture"},"ordinary":{"value":"retained"}}',
  );

  const expected = JSON.parse(
    '{"__proto__":{"password":"[REDACTED]"},"constructor":{"apiKey":"[REDACTED]"},"toString":{"token":"[REDACTED]"},"ordinary":{"value":"retained"}}',
  );

  assert.deepEqual(sanitize(input), expected);
  assert.equal(Object.getOwnPropertyDescriptor(input, "__proto__").value.password, "fixture");
  assert.equal(withinDepth(input, 1), true);
  assert.equal(withinDepth(input, 0), false);
});

test("object predicates retain non-JSON object and callable traversal behavior", () => {
  const callable = Object.assign(() => undefined, { child: { token: "fixture" } });
  const values = [Object.create(null), new Date(0), new Map(), new Set(), /fixture/u];

  for (const value of values) {
    value.child = { token: "fixture" };
    assert.deepEqual(sanitize(value), { child: { token: "[REDACTED]" } });
    assert.equal(withinDepth(value, 0), false);
  }

  assert.equal(sanitize(callable), callable);
  assert.equal(withinDepth(callable, 0), true);
  assert.deepEqual(sanitize([null, false, 0, "value"]), [null, false, 0, "value"]);
  assert.equal(withinDepth([[]], 0), false);
});

test("many shallow JSON objects retain every entry and obey the nesting boundary", () => {
  const input = Array.from({ length: 10_000 }, (_, index) => ({ index, secret: "fixture" }));
  const output = sanitize(input);

  assert.equal(output.length, input.length);
  assert.ok(output.every((value, index) => value.index === index && value.secret === "[REDACTED]"));
  assert.equal(withinDepth(input, 1), true);
  assert.equal(withinDepth(input, 0), false);
});
