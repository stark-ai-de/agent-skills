import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import manifestSchema from "../vendor/agent-plugins/1.0.0/plugin.schema.json" with { type: "json" };
import mcpSchema from "../vendor/agent-plugins/1.0.0/mcp.schema.json" with { type: "json" };
import {
  buildFocusEntries,
  qualifiedUrl,
  packageFocus,
  validateQualificationRecord,
} from "../plugin/package-focus-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const assertDescriptors = (files, endpoint) => {
  const parse = (name) => JSON.parse(files.get(name));
  const plugin = parse("plugin.json");
  const mcp = parse("mcp.json");
  const validator = new Ajv2020({ strict: false });
  assert.equal(validator.validate(manifestSchema, plugin), true, JSON.stringify(validator.errors));
  const portable = structuredClone(mcp);
  delete portable.mcpServers.focus.extensions;
  assert.equal(validator.validate(mcpSchema, portable), true, JSON.stringify(validator.errors));
  assert.equal(plugin.name, "stark-ai-focus");
  assert.equal(plugin.extensions["com.openai"].onboardingSkill, "./skills/focus-mode/SKILL.md");
  assert.deepEqual(Object.keys(mcp.mcpServers), ["focus"]);
  assert.deepEqual(mcp.mcpServers.focus, {
    type: "streamable-http",
    url: endpoint,
    extensions: { "com.openai": { auth: { type: "none" } } },
  });
};

const assertPayload = (files) => {
  const skills = [...files.keys()].filter((file) => file.endsWith("/SKILL.md")).toSorted();
  assert.deepEqual(skills, ["skills/bionic-reading/SKILL.md", "skills/focus-mode/SKILL.md"]);
  const provenance = JSON.parse(files.get("source-manifest.json"));

  for (const [name, data] of files) {
    if (name !== "source-manifest.json") {
      assert.equal(provenance.files[name], createHash("sha256").update(data).digest("hex"));
    }

    if (name.startsWith("skills/")) {
      assert.deepEqual(data, readFileSync(`incubator/skills/productivity/${name.slice(7)}`));
    }

    assert.doesNotMatch(name, /(?:node_modules|\.codex-plugin|(?:^|\/)hooks\/|\.(?:js|exe|sh)$)/u);
  }

  assert.equal(
    [...files.keys()].filter(
      (name) => name.startsWith("skills/focus-mode/references/profiles/") && name.endsWith(".md"),
    ).length,
    5,
  );
  assert.ok(files.has("skills/focus-mode/THIRD_PARTY_NOTICES.md"));
};

test("the test fixture selects both skills and exactly one anonymous Reader", async () => {
  // In-memory structural fixture. The public deployment gate is exercised separately.
  const options = { endpoint: "https://fixture.focus.invalidhost.dev/mcp" };
  const entries = await buildFocusEntries(options);
  const bytes = encodeZipStoreV1(entries);
  assert.deepEqual(bytes, encodeZipStoreV1(await buildFocusEntries(options)));
  const files = new Map(entries.map((entry) => [entry.path, entry.data]));
  assertDescriptors(files, options.endpoint);
  assertPayload(files);
});

test("reject non-deployable endpoint and channel inputs", async () => {
  for (const url of [
    "https://localhost/mcp",
    "http://focus.domain.org",
    "https://127.0.0.1/mcp",
    "https://example.com",
    "https://name:password@foo.org",
    "https://host.test",
    "https://foo.org/?key=x",
  ]) {
    assert.throws(() => qualifiedUrl(url));
  }

  await assert.rejects(
    buildFocusEntries({ channel: "release-now", endpoint: "https://foo.org" }),
    /channel/u,
  );
  await assert.rejects(packageFocus({ evidence: "absent-qualification-receipt.json" }), /ENOENT/u);
});

const source = { version: "0.1.0" };

const qualification = {
  pluginVersion: "0.1.0",
  serviceVersion: "0.1.0",
  formatterVersion: "1.2.3",
  protocolVersion: "2025-06-18",
  toolSchemaVersion: 1,
  serviceDigest: `sha256:${"a".repeat(64)}`,
  resourceDigest: `sha256:${"b".repeat(64)}`,
  observedAt: "2026-12-02T12:00:00.000Z",
  endpoint: "https://focus.stark-ai.de/mcp",
  resourceUri: "ui://stark-ai-focus/reader/1.0.1.html",
  tools: ["format_text", "open_reader"],
};

test("accept exact typed Reader qualification contract", () => {
  assert.deepEqual(validateQualificationRecord(qualification, source), {
    endpoint: qualification.endpoint,
  });
});

test("reject drifted Reader URI and non-exact tool membership", () => {
  for (const patch of [
    { resourceUri: "ui://stark-ai-focus/reader/2.0.0.html" },
    { resourceUri: "ui://other/reader/1.0.0.html" },
    { tools: ["format_text"] },
    { tools: ["format_text", "open_reader", "set_preference"] },
    { tools: ["format_text", "format_text"] },
  ]) {
    assert.throws(
      () => validateQualificationRecord({ ...qualification, ...patch }, source),
      /qualification evidence/u,
    );
  }
});

test("reject untyped versions and non-canonical MCP endpoint", () => {
  for (const patch of [
    { serviceVersion: 1 },
    { formatterVersion: {} },
    { protocolVersion: true },
    { protocolVersion: "latest" },
    { protocolVersion: "2025-99-99" },
    { toolSchemaVersion: "1" },
    { endpoint: "https://FOCUS.stark-ai.de/mcp" },
    { endpoint: "https://focus.stark-ai.de/mcp/" },
    { endpoint: "https://focus.stark-ai.de/readyz" },
  ]) {
    assert.throws(
      () => validateQualificationRecord({ ...qualification, ...patch }, source),
      /qualification evidence/u,
    );
  }
});
