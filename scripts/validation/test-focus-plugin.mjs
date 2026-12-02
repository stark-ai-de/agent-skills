import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import manifestSchema from "../vendor/agent-plugins/1.0.0/plugin.schema.json" with { type: "json" };
import mcpSchema from "../vendor/agent-plugins/1.0.0/mcp.schema.json" with { type: "json" };
import { buildFocusEntries, qualifiedUrl, packageFocus } from "../plugin/package-focus-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

test("the test fixture selects both skills and exactly one anonymous Reader", async () => {
  // In-memory structural fixture. The public deployment gate is exercised separately.
  const options = { endpoint: "https://fixture.focus.invalidhost.dev/mcp" };
  const entries = await buildFocusEntries(options);
  const bytes = encodeZipStoreV1(entries);
  assert.deepEqual(bytes, encodeZipStoreV1(await buildFocusEntries(options)));
  const files = new Map(entries.map((entry) => [entry.path, entry.data]));
  const parse = (name) => JSON.parse(files.get(name));
  const plugin = parse("plugin.json");
  const mcp = parse("mcp.json");
  const validator = new Ajv2020({ strict: false });
  assert.equal(validator.validate(manifestSchema, plugin), true, JSON.stringify(validator.errors));
  // OpenAI's per-server authentication key extends the published 1.0.0 schema.
  const portable = structuredClone(mcp);
  delete portable.mcpServers.focus.extensions;
  assert.equal(validator.validate(mcpSchema, portable), true, JSON.stringify(validator.errors));
  assert.equal(plugin.name, "stark-ai-focus");
  assert.equal(plugin.extensions["com.openai"].onboardingSkill, "./skills/focus-mode/SKILL.md");
  assert.deepEqual(Object.keys(mcp.mcpServers), ["focus"]);
  assert.deepEqual(mcp.mcpServers.focus, {
    type: "streamable-http",
    url: options.endpoint,
    extensions: { "com.openai": { auth: { type: "none" } } },
  });
  const skills = [...files.keys()].filter((file) => file.endsWith("/SKILL.md")).sort();
  assert.deepEqual(skills, ["skills/bionic-reading/SKILL.md", "skills/focus-mode/SKILL.md"]);
  const provenance = parse("source-manifest.json");
  for (const [name, data] of files) {
    if (name !== "source-manifest.json")
      assert.equal(provenance.files[name], createHash("sha256").update(data).digest("hex"));
    if (name.startsWith("skills/"))
      assert.deepEqual(data, readFileSync("incubator/skills/productivity/" + name.slice(7)));
    assert.doesNotMatch(name, /(?:node_modules|\.codex-plugin|(?:^|\/)hooks\/|\.(?:js|exe|sh)$)/);
  }
  assert.equal(
    [...files.keys()].filter(
      (name) => name.startsWith("skills/focus-mode/references/profiles/") && name.endsWith(".md"),
    ).length,
    5,
  );
  assert.ok(files.has("skills/focus-mode/THIRD_PARTY_NOTICES.md"));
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
  ])
    assert.throws(() => qualifiedUrl(url));
  await assert.rejects(
    buildFocusEntries({ channel: "release-now", endpoint: "https://foo.org" }),
    /channel/,
  );
  await assert.rejects(packageFocus({ evidence: "absent-qualification-receipt.json" }), /ENOENT/);
});
