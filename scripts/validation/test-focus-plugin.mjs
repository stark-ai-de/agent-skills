import { assertPluginSkills } from "./lib/assert-plugin-skills.mjs";
import { pluginSkillErrors, validatePluginSkills } from "../catalog/plugin-skills.mjs";
import { focusSkillSource } from "../lib/focus-skill-source.mjs";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { readAttestedReceipt } from "../../packages/focus-mcp/scripts/component-receipt.mjs";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import manifestSchema from "../vendor/agent-plugins/1.0.0/plugin.schema.json" with { type: "json" };
import mcpSchema from "../vendor/agent-plugins/1.0.0/mcp.schema.json" with { type: "json" };
import { buildFocusEntries, qualifiedUrl, packageFocus } from "../plugin/package-focus-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import {
  assertFocusListing,
  assertNativeManifest,
  assertPayload,
} from "./focus-listing-assertions.mjs";

const focusSources = ["skills/productivity/bionic-reading", "skills/productivity/focus-mode"];

const assertDescriptors = (files, endpoint) => {
  const parse = (name) => JSON.parse(files.get(name));
  const plugin = parse("plugin.json");
  const mcp = parse("mcp.json");
  const validator = new Ajv2020({ strict: false });
  assert.equal(validator.validate(manifestSchema, plugin), true, JSON.stringify(validator.errors));
  assert.equal(validator.validate(mcpSchema, mcp), true, JSON.stringify(validator.errors));
  assert.equal(plugin.name, "stark-ai-focus");
  assert.equal(plugin.extensions["com.openai"].onboardingSkill, "./skills/focus-mode/SKILL.md");
  const openai = plugin.extensions["com.openai"];
  assertFocusListing(plugin, files.get("README.md"));
  assert.ok(openai.interface.shortDescription.length <= 30);
  assert.equal(openai.review.commerce, false);
  assert.equal(openai.review.test_cases.positive.length, 5);
  assert.equal(openai.review.test_cases.negative.length, 3);

  if (openai.review.demo_recording_url) {
    assert.match(
      openai.review.demo_recording_url,
      /^https:\/\/stark-ai-developer-review\.vercel\.app\/focus\//u,
    );
  }

  assert.deepEqual(openai.publication.countries, []);
  assert.ok(openai.publication.translations["de-DE"].description.includes("stark AI Focus"));
  assert.deepEqual(Object.keys(mcp.mcpServers), ["focus"]);
  assert.deepEqual(mcp.mcpServers.focus, {
    type: "streamable-http",
    url: endpoint,
  });
};

const verifiedFocusFiles = async (options) => {
  const entries = await buildFocusEntries(options);
  const bytes = encodeZipStoreV1(entries);

  assert.deepEqual(bytes, encodeZipStoreV1(await buildFocusEntries(options)));
  assertPluginSkills(bytes, focusSources);

  return new Map(entries.map(({ path: name, data }) => [name, data]));
};

test("the test fixture selects both skills and exactly one anonymous Reader", async () => {
  const endpoint = "https://fixture.focus.invalidhost.dev/mcp";
  const files = await verifiedFocusFiles({ endpoint });

  assertDescriptors(files, endpoint);
  assertPayload(files);
});

test("OpenAI uploads declare anonymous auth and hash the emitted MCP descriptor", async () => {
  const endpoint = "https://fixture.focus.invalidhost.dev/mcp";
  const files = await verifiedFocusFiles({ endpoint, target: "openai" });

  assert.equal(files.has("plugin.json"), false);
  assert.equal(files.has("mcp.json"), false);
  const portable = await buildFocusEntries({ endpoint });
  const portableManifest = JSON.parse(portable.find((entry) => entry.path === "plugin.json").data);
  assertNativeManifest(files, endpoint, portableManifest);
  assertPayload(files, true);
});

test("reject non-deployable endpoint, target and channel inputs", async () => {
  await assert.rejects(
    buildFocusEntries({ target: "unknown", endpoint: "https://foo.org" }),
    /target/u,
  );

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
});

const retiredReaderDigest = "679394b610c6aeef46b95ec3fc4698b3de088caf591d24038142367da7e03d22";

const qualification = {
  kind: "deployment",
  deploymentId: "dpl_testCandidate",
  deploymentUrl: "https://stark-ai-focus-mcp-fixture.vercel.app",
  sourceRevision: "0".repeat(40),
  lockDigest: `sha256:${"c".repeat(64)}`,
  sdk: { server: "2.4.0", node: "2.1.2", extApps: "2.0.4" },
  serviceVersion: "0.1.0",
  formatterVersion: "1.2.3",
  protocolVersion: "2025-06-18",
  toolSchemaVersion: 1,
  serviceDigest: `sha256:${"a".repeat(64)}`,
  resourceDigest: `sha256:${retiredReaderDigest}`,
  observedAt: "2026-12-02T12:00:00.000Z",
  endpoint: "https://focus.stark-ai.de/mcp",
  resourceUri: "ui://stark-ai-focus/reader/1.0.2.html",
  tools: ["format_text", "open_reader"],
};

const assertPinnedComponent = (calls) => {
  const args = readFileSync(calls, "utf-8").trim().split("\n");
  const value = (name) => args[args.indexOf(name) + 1];
  assert.equal(value("--repo"), "stark-ai-de/agent-skills");
  assert.equal(
    value("--signer-workflow"),
    "stark-ai-de/agent-skills/.github/workflows/deploy-focus-mcp.yml",
  );
  assert.equal(value("--source-ref"), `refs/tags/focus-mcp-v${qualification.serviceVersion}`);
  assert.equal(value("--source-digest"), qualification.sourceRevision);
  assert.equal(value("--signer-digest"), qualification.sourceRevision);
};

test("qualification verifier pins the service workflow, component tag and service source; signature failure stops service rollback", (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "focus-receipt-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const record = path.join(directory, "focus-mcp-qualification.json");
  const calls = path.join(directory, "args");
  writeFileSync(record, JSON.stringify(qualification));
  writeFileSync(
    path.join(directory, "gh"),
    '#!/bin/sh\nprintf "%s\\n" "$@" > "$FOCUS_TEST_ARGS"\nexit "$FOCUS_TEST_STATUS"\n',
    { mode: 0o755 },
  );
  const saved = { ...process.env };
  t.after(() => {
    process.env.PATH = saved.PATH;
    delete process.env.FOCUS_TEST_ARGS;
    delete process.env.FOCUS_TEST_STATUS;
  });
  process.env.PATH = `${directory}${path.delimiter}${saved.PATH}`;
  process.env.FOCUS_TEST_ARGS = calls;
  process.env.FOCUS_TEST_STATUS = "0";
  assert.deepEqual(readAttestedReceipt(record, "deployment"), qualification);
  assertPinnedComponent(calls);
  process.env.FOCUS_TEST_STATUS = "1";
  assert.throws(() => readAttestedReceipt(record, "deployment"));
});

test("the OpenAI ZIP can be built directly from the Focus sources", async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "focus-package-"));

  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const output = path.join(directory, "focus-plugin.zip");

  const entries = await buildFocusEntries({
    target: "openai",
    endpoint: "https://focus-mcp.stark-ai.de/mcp",
  });

  await packageFocus({ output, target: "openai" });

  assert.deepEqual(readFileSync(output), encodeZipStoreV1(entries));
});

test("plugin entry points require public standalone metadata across descriptor shapes", () => {
  const entry = { name: "focus-mode", source: "skills/productivity/focus-mode" };
  const catalog = new Map([[entry.source, { name: entry.name }]]);

  for (const descriptor of [
    { name: "stark-ai-focus", skills: [entry.name] },
    { skills: [entry] },
    { skill: entry },
  ]) {
    assert.deepEqual(pluginSkillErrors(descriptor, catalog), []);
    assert.equal(pluginSkillErrors(descriptor, new Map()).length, 1);
    const renamed = new Map([[entry.source, { name: "different" }]]);
    assert.equal(pluginSkillErrors(descriptor, renamed).length, 1);
  }

  catalog.set(entry.source, { name: entry.name, metadata: { internal: true } });
  assert.equal(
    pluginSkillErrors({ name: "stark-ai-focus", skills: [entry.name] }, catalog).length,
    1,
  );
  assert.equal(
    pluginSkillErrors({ skill: { ...entry, source: `incubator/${entry.source}` } }, catalog).length,
    1,
  );
});

test("malformed descriptors cannot hide a missing standalone skill or abort validation", () => {
  const member = { name: "focus-mode", source: "skills/productivity/focus-mode" };
  const catalog = new Map([[member.source, member]]);

  for (const descriptor of [
    null,
    {},
    { skills: [] },
    { skills: null },
    { skill: null },
    { skill: undefined, skills: [member] },
    { skill: member, skills: undefined },
    { skill: null, skills: [member] },
    { skill: member, skills: null },
    { skill: member, skills: [member] },
    { skill: "", skills: [member] },
    { skill: { ...member, name: " " } },
    { skill: { ...member, source: "" } },
    { name: "stark-ai-focus", skill: null, skills: [member.name] },
    { name: "stark-ai-focus", skills: [""] },
    { skills: "focus-mode" },
    { skills: [null] },
    { skill: member, skills: [] },
    { skill: { ...member, source: "incubator/hidden" }, skills: [member] },
    { name: "stark-ai-focus", skills: [member] },
    { name: "stark-ai-focus", skill: member.name },
  ]) {
    assert.ok(pluginSkillErrors(descriptor, catalog).length > 0);
  }
});

test("catalog reports every invalid descriptor by filename and excludes nested references", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "plugin-catalog-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, "plugin-sources");
  mkdirSync(directory);

  const sources = {
    "stark-ai-developer": "plugin-sources/bad.json",
    "stark-ai-focus": "plugin-sources/empty.json",
    "stark-ai-ads": "plugin-sources/nested.json",
  };

  writeFileSync(path.join(directory, "registry.json"), JSON.stringify({ sources }));
  const name = "nested";
  const source = "skills/productivity/focus-mode/references/nested";
  writeFileSync(path.join(directory, "bad.json"), "{");
  writeFileSync(path.join(directory, "empty.json"), "null");
  writeFileSync(
    path.join(directory, "nested.json"),
    JSON.stringify({
      $schema: "./source.schema.json",
      name: "stark-ai-ads",
      skill: { name, source },
    }),
  );
  writeFileSync(path.join(directory, "source.schema.json"), JSON.stringify({ type: "object" }));

  const errors = validatePluginSkills(root, [
    { category: "productivity", name, rel: path.join(source, "SKILL.md") },
  ]);

  assert.equal(errors.length, 3);

  for (const descriptor of Object.values(sources)) {
    assert.ok(errors.some((error) => error.startsWith(`${descriptor}:`)));
  }

  assert.ok(errors.some((error) => error.includes("nested.json") && error.includes(source)));
});

test("only candidate builds may fall back to an internal Focus source before promotion", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "focus-source-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = "focus-mode";
  const source = `skills/productivity/${name}`;
  const candidate = `incubator/${source}`;
  mkdirSync(path.join(root, candidate), { recursive: true });
  writeFileSync(path.join(root, candidate, "SKILL.md"), "internal");
  assert.equal(focusSkillSource(root, "candidate", name), candidate);
  assert.equal(focusSkillSource(root, "public", name), source);
  mkdirSync(path.join(root, source), { recursive: true });
  writeFileSync(path.join(root, source, "SKILL.md"), "public");
  assert.equal(focusSkillSource(root, "candidate", name), source);
  assert.equal(focusSkillSource(root, "public", name), source);
});
