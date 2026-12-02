import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("both Vercel functions package every readiness artifact", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf-8"));
  const expected = "dist/{reader-1.0.0.html,reader-1.0.1.html,format-worker.js,provenance.json}";
  assert.equal(config.functions["api/mcp.ts"].includeFiles, expected);
  assert.equal(config.functions["api/readyz.ts"].includeFiles, expected);
  assert.match(config.buildCommand, /@stark-ai\/bionic-reading build/u);
  assert.equal(config.outputDirectory, "public");
  assert.notEqual(config.outputDirectory, "dist");
});

test("generated build versions match their owning package manifests", async () => {
  const service = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf-8"));

  const formatter = JSON.parse(
    await readFile(new URL("../../bionic-reading/package.json", import.meta.url), "utf-8"),
  );

  const generated = await import("../src/build-info.generated.ts");
  assert.equal(generated.SERVICE_VERSION, service.version);
  assert.equal(generated.FORMATTER_VERSION, formatter.version);
});
