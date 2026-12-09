import assert from "node:assert/strict";
import test from "node:test";
import { provenanceSchema } from "../src/provenance.ts";

const provenance = {
  sourceRevision: "uncommitted",
  lockDigest: `sha256:${"a".repeat(64)}`,
  sdk: { server: "2.4.0", node: "2.1.2", extApps: "2.0.4" },
  ui: { uri: "ui://stark-ai-focus/reader/1.0.5.html", sha256: "b".repeat(64) },
};

test("readiness provenance accepts generated fields and local source identities", () => {
  assert.deepEqual(provenanceSchema.parse(provenance), provenance);
});

test("readiness provenance rejects missing or malformed build fields", () => {
  const invalid = [
    null,
    {},
    { ...provenance, sourceRevision: 42 },
    { ...provenance, sourceRevision: "" },
    { ...provenance, lockDigest: "sha256:incomplete" },
    { ...provenance, sdk: { server: "2.4.0" } },
    { ...provenance, sdk: { ...provenance.sdk, node: null } },
    { ...provenance, ui: { ...provenance.ui, uri: "https://example.test/reader.html" } },
    { ...provenance, ui: { ...provenance.ui, sha256: false } },
  ];

  for (const value of invalid) {
    assert.equal(provenanceSchema.safeParse(value).success, false);
  }
});
