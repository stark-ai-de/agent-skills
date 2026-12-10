import test from "node:test";
import assert from "node:assert/strict";
import { validateReport } from "../scripts/render-report.mjs";
import { exampleReport } from "../assets/report-recipes.mjs";

test("plain and null-prototype report extensions retain all JSON values", () => {
  const report = exampleReport("r01");
  report.consumerExtension = Object.assign(Object.create(null), {
    rows: [{ value: 0 }, { value: null }, { value: false }],
  });

  assert.equal(validateReport(report), report);
  assert.equal(
    JSON.stringify(report.consumerExtension),
    '{"rows":[{"value":0},{"value":null},{"value":false}]}',
  );
});

test("record-like prototypes and tags never make callables valid report data", () => {
  const report = exampleReport("r01");

  for (const prototype of [null, Object.prototype, Array.prototype]) {
    const values = [
      () => prototype,
      async () => prototype,
      function* values() {
        yield prototype;
      },
    ];

    for (const value of values) {
      Object.setPrototypeOf(value, prototype);
      report.consumerExtension = { value };
      assert.throws(() => validateReport(report), /value is not JSON representable/u);
      Object.defineProperty(value, Symbol.toStringTag, { value: "Object" });
      assert.throws(() => validateReport(report), /value is not JSON representable/u);
    }
  }
});

test("report validation rejects accessors without evaluating them", () => {
  const report = exampleReport("r01");
  let reads = 0;

  const rejectGetter = () => {
    reads += 1;
    throw new Error("Report data must not invoke getters");
  };

  for (const key of ["value", Symbol.toStringTag]) {
    report.consumerExtension = Object.defineProperty({}, key, {
      enumerable: true,
      get: rejectGetter,
    });
    assert.throws(() => validateReport(report), /enumerable data property|symbol key/u);
  }

  assert.equal(reads, 0);
});

test("JSON validation observes a proxy only through its established property contract", () => {
  const report = exampleReport("r01");
  let prototypes = 0;
  report.consumerExtension = new Proxy(
    { value: 1 },
    {
      getPrototypeOf(target) {
        prototypes += 1;

        return Reflect.getPrototypeOf(target);
      },
      has() {
        throw new Error("Report validation must not inspect proxy tags");
      },
    },
  );

  assert.equal(validateReport(report), report);
  assert.equal(prototypes, 1);
});
