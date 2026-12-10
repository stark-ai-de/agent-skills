import assert from "node:assert/strict";
import { canonicalJson, hashJson } from "../lib/canonical-json.mjs";

const record = Object.assign(Object.create(null), { z: [{ b: 2, a: 1 }], a: null });
const expected = '{\n  "a": null,\n  "z": [\n    {\n      "a": 1,\n      "b": 2\n    }\n  ]\n}\n';

assert.equal(canonicalJson(record), expected);

assert.equal(hashJson(record), hashJson({ a: null, z: [{ a: 1, b: 2 }] }));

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
    assert.equal(canonicalJson({ value }), "{}\n");
    assert.equal(canonicalJson([value]), "[\n  null\n]\n");
  }
}

let tagReads = 0;

const tagged = Object.defineProperty({ a: 1 }, Symbol.toStringTag, {
  get() {
    tagReads += 1;
    throw new Error("A tag getter is not part of canonical JSON");
  },
});

assert.equal(canonicalJson(tagged), '{\n  "a": 1\n}\n');

assert.equal(tagReads, 0);

assert.equal(canonicalJson({ a: 1, [Symbol.toStringTag]: "Function" }), canonicalJson({ a: 1 }));

const reads = [];

const proxy = new Proxy(
  { b: 2, a: 1 },
  {
    get(target, key) {
      reads.push(key);

      return target[key];
    },
    getPrototypeOf() {
      throw new Error("Canonical JSON does not inspect a proxy prototype");
    },
    has() {
      throw new Error("Canonical JSON does not inspect proxy tags");
    },
  },
);

assert.equal(canonicalJson(proxy), canonicalJson({ a: 1, b: 2 }));

assert.deepEqual(reads, ["a", "b"]);

console.log("Canonical JSON ordering, callable and property-observation contracts passed.");
