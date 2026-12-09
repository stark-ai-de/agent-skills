import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import developerMcp from "../../../api/developer/mcp.mjs";
import developerHealth from "../../../api/developer/health.mjs";
import { requestRpc, startFocusTarget } from "./rpc.mjs";

test("the built Developer route preserves its own catalog and input limits", async () => {
  const target = { send: developerMcp.fetch, url: "https://preview.invalid/developer/mcp" };
  const result = await requestRpc(target, { method: "tools/list" });
  assert.deepEqual(result.result.tools.map(({ name }) => name).toSorted(), [
    "validate_plugin_manifest",
    "validate_skill_metadata",
  ]);

  const valid = await requestRpc(target, {
    method: "tools/call",
    params: {
      name: "validate_skill_metadata",
      arguments: { frontmatter: "name: example\ndescription: Example", directory_name: "example" },
    },
  });

  assert.equal(valid.result.structuredContent.valid, true);
  const large = new Request(target.url, { method: "POST", body: "x".repeat(131_073) });
  const rejected = await target.send(large);
  assert.equal(rejected.status, 413);

  const health = await developerHealth.fetch(
    new Request("https://preview.invalid/developer/health"),
  );

  assert.equal(health.status, 200);
  assert.equal(health.headers.get("cache-control"), "no-store");
});

test("the built Focus route retains its catalog and every Reader resource", async (context) => {
  const target = await startFocusTarget(context);
  const tools = await requestRpc(target, { method: "tools/list" });
  assert.deepEqual(tools.result.tools.map(({ name }) => name).toSorted(), [
    "format_text",
    "open_reader",
  ]);
  const listed = await requestRpc(target, { method: "resources/list" });

  const retained = JSON.parse(
    fs.readFileSync("packages/focus-mcp/resources/retained.json", "utf-8"),
  );

  assert.equal(listed.result.resources.length, Object.keys(retained).length);

  await Promise.all(
    Object.entries(retained).map(async ([expectedUri, expectedDigest]) => {
      const result = await requestRpc(target, {
        method: "resources/read",
        params: { uri: expectedUri },
      });

      const [{ uri, text }] = result.result.contents;
      assert.equal(uri, expectedUri);
      assert.equal(createHash("sha256").update(text).digest("hex"), expectedDigest);
    }),
  );
});
