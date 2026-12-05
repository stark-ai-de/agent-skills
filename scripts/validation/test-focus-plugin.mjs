import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  componentIdentity,
  readAttestedReceipt,
} from "../../packages/focus-mcp/scripts/component-receipt.mjs";
import { validateHandoff } from "../plugin/prepare-focus-release.mjs";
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
  assert.equal(validator.validate(mcpSchema, mcp), true, JSON.stringify(validator.errors));
  assert.equal(plugin.name, "stark-ai-focus");
  assert.equal(plugin.extensions["com.openai"].onboardingSkill, "./skills/focus-mode/SKILL.md");
  const openai = plugin.extensions["com.openai"];
  assert.equal(openai.interface.displayName, "stark AI Focus");
  assert.ok(openai.interface.shortDescription.length <= 30);
  const site = "https://stark-ai-de.github.io/agent-skills";
  const website = `${site}/plugins/stark-ai-focus/`;
  assert.equal(plugin.homepage, website);
  assert.equal(plugin.repository, "https://github.com/stark-ai-de/agent-skills");
  assert.equal(openai.interface.websiteURL, website);
  assert.equal(openai.interface.supportURL, `${site}/support/#focus`);
  assert.equal(openai.interface.privacyPolicyURL, `${site}/privacy/#focus`);
  assert.equal(openai.interface.termsOfServiceURL, `${site}/terms/#focus`);
  assert.ok(files.get("README.md").toString().includes(website));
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

test("accept exact typed Reader qualification contract", () => {
  assert.deepEqual(validateQualificationRecord(qualification), {
    endpoint: qualification.endpoint,
  });
});

test("accept the current Reader and immutable Vercel deployment suffix", () => {
  const endpoint = "https://focus-mcp.stark-ai.de/mcp";

  const record = {
    ...qualification,
    endpoint,
    deploymentUrl: "https://stark-ai-focus-je47hfqw8-servrox-solutions.vercel.app",
    resourceUri: "ui://stark-ai-focus/reader/1.0.4.html",
    resourceDigest: "sha256:1b1bbc61cc87df194472d20fb0fa14d27feba7c52b30b02ea4190b2aa0613824",
  };

  assert.deepEqual(validateQualificationRecord(record), { endpoint });
});

test("reject drifted Reader URI and non-exact tool membership", () => {
  for (const patch of [
    { resourceUri: "ui://stark-ai-focus/reader/2.0.0.html" },
    { resourceUri: "ui://other/reader/1.0.0.html" },
    { resourceDigest: `sha256:${"b".repeat(64)}` },
    { deploymentUrl: "https://other-project.vercel.app" },
    { tools: ["format_text"] },
    { tools: ["format_text", "open_reader", "set_preference"] },
    { tools: ["format_text", "format_text"] },
  ]) {
    assert.throws(
      () => validateQualificationRecord({ ...qualification, ...patch }),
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
      () => validateQualificationRecord({ ...qualification, ...patch }),
      /qualification evidence/u,
    );
  }
});

const handoff = () => {
  const component = { ...qualification, observedAt: "2025-05-01T10:00:00Z" };
  const identity = componentIdentity(component);
  const zipSha256 = "a".repeat(64);
  const observedAt = "2025-05-02T10:00:00Z";

  const nativeObservations = ["Chat", "Work"].map((host) => ({
    host,
    hostVersion: "fixture",
    protocolVersion: "2025-03-26",
    reader: true,
    observedAt,
    zipSha256,
    ...identity,
  }));

  return {
    component,
    version: "1.5.0",
    zipSha256,
    native: { pluginVersion: "1.5.0", nativeObservations },
    rollback: {
      kind: "rollback",
      observedAt,
      zipSha256,
      candidate: identity,
      target: { ...identity, deploymentId: "dpl_old" },
    },
  };
};

test("bind both dated native observations and rollback to the independent service release", () => {
  assert.doesNotThrow(() => validateHandoff(handoff()));

  for (const fields of [
    { serviceDigest: `sha256:${"f".repeat(64)}` },
    { sourceRevision: "9".repeat(40) },
    { deploymentId: "dpl_changed" },
    { resourceDigest: `sha256:${"7".repeat(64)}` },
  ]) {
    const replay = handoff();
    Object.assign(replay.component, fields);
    assert.throws(() => validateHandoff(replay));
    const oldRollback = handoff();
    Object.assign(oldRollback.rollback.candidate, fields);
    assert.throws(() => validateHandoff(oldRollback));
  }

  for (const change of [
    { observedAt: undefined },
    { observedAt: "2024-02-31T12:00:00Z" },
    { zipSha256: "f".repeat(64) },
    { hostVersion: "" },
  ]) {
    const replay = handoff();
    Object.assign(replay.native.nativeObservations[1], change);
    assert.throws(() => validateHandoff(replay));
  }

  const missing = handoff();
  missing.native.nativeObservations.pop();
  assert.throws(() => validateHandoff(missing), /Work/u);
  const wrongZip = handoff();
  wrongZip.rollback.zipSha256 = "0".repeat(64);
  assert.throws(() => validateHandoff(wrongZip));
});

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

test("qualification verifier pins the service workflow, component tag and service source; signature failure stops packaging", async (t) => {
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
  await assert.rejects(
    packageFocus({ evidence: record, output: path.join(directory, "must-not-exist.zip") }),
  );
});
