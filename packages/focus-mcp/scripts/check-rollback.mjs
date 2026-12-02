import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const [origin, deploymentId, expectedDigest] = process.argv.slice(2);
const endpoint = new URL("/mcp", origin);

assert.equal(endpoint.protocol, "https:");

assert.match(deploymentId, /^dpl_[a-zA-Z0-9]+$/u);

assert.match(expectedDigest, /^sha256:[a-f0-9]{64}$/u);

const readyResponse = await fetch(new URL("/readyz", endpoint), {
  redirect: "error",
  signal: AbortSignal.timeout(10_000),
});

assert.equal(readyResponse.status, 200);

const ready = await readyResponse.json();

assert.equal(ready.ready, true);

assert.equal(ready.deploymentId, deploymentId);

assert.equal(ready.serviceDigest, expectedDigest);

assert.equal(ready.toolSchemaVersion, 1);

const expected = JSON.parse(
  await readFile(new URL("../resources/retained.json", import.meta.url), "utf-8"),
);

const client = new Client({ name: "focus-rollback-check", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(endpoint);

await client.connect(transport);

try {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).toSorted(), ["format_text", "open_reader"]);

  const readAsset = async ([uri, digest]) => {
    const { contents } = await client.readResource({ uri });
    const asset = contents.find((entry) => entry.uri === uri);

    assert.equal(asset?.mimeType, "text/html;profile=mcp-app");

    assert.equal(createHash("sha256").update(asset.text).digest("hex"), digest);
  };

  const callTool = async (name) => {
    const response = await client.callTool({ name, arguments: { markdown: "Reading helps" } });

    assert.equal(response.structuredContent?.markdown, "**Read**ing **hel**ps");
  };

  await Promise.all(Object.entries(expected).map(readAsset));

  await Promise.all(tools.map((tool) => callTool(tool.name)));

  process.stdout.write(
    `Confirmed ${deploymentId}: both tools and ${Object.keys(expected).length} immutable resources.\n`,
  );
} finally {
  await client.close();
}
