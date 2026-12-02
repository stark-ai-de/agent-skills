import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((value, index, all) => (value.startsWith("--") ? [value.slice(2), all[index + 1]] : null))
    .filter(Boolean),
);

if (!args.endpoint || !args["service-digest"] || !args["plugin-version"] || !args.output) {
  throw new Error(
    "Usage: qualify-endpoint.mjs --endpoint https://…/mcp --service-digest sha256:… --plugin-version X.Y.Z --output receipt.json",
  );
}

const endpoint = new URL(args.endpoint);

if (endpoint.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(endpoint.hostname)) {
  throw new Error("A deployed public HTTPS endpoint is required.");
}

if (!/^sha256:[a-f0-9]{64}$/u.test(args["service-digest"])) {
  throw new Error("service-digest must be an externally verified immutable Vercel build digest.");
}

const client = new Client({ name: "focus-mcp-qualification", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(endpoint);

await client.connect(transport);

try {
  const [{ tools }, { resources }] = await Promise.all([
    client.listTools(),
    client.listResources(),
  ]);

  const resourceUri = "ui://stark-ai-focus/reader/1.0.0.html";

  if (!resources.some((entry) => entry.uri === resourceUri)) {
    throw new Error("Reader resource not listed.");
  }

  const resource = await client.readResource({ uri: resourceUri });

  const html = resource.contents.find(
    (entry) => entry.uri === resourceUri && "text" in entry,
  )?.text;

  if (!html) {
    throw new Error("Reader resource missing.");
  }

  const readyResponse = await fetch(new URL("/readyz", endpoint), {
    signal: AbortSignal.timeout(10_000),
  });

  if (!readyResponse.ok) {
    throw new Error(`Readiness failed: ${readyResponse.status}`);
  }

  const ready = await readyResponse.json();
  const resourceDigest = createHash("sha256").update(html).digest("hex");
  assert.equal(ready.ready, true, "Deployment did not report readiness.");
  assert.equal(
    ready.resourceDigest,
    resourceDigest,
    "Reader bytes differ from deployment provenance.",
  );

  const markdown = "Reading helps";

  const [formatted, original] = await Promise.all([
    client.callTool({ name: "format_text", arguments: { markdown } }),
    client.callTool({ name: "open_reader", arguments: { markdown, options: { enabled: false } } }),
  ]);

  assert.equal(formatted.structuredContent?.markdown, "**Read**ing **hel**ps");
  assert.equal(original.structuredContent?.markdown, markdown);
  assert.equal(original.structuredContent?.skippedReason, "disabled");

  if (ready.serviceDigest !== args["service-digest"]) {
    throw new Error(
      `Deployed service digest mismatch: expected ${args["service-digest"]}, received ${ready.serviceDigest ?? "none"}.`,
    );
  }

  const receipt = {
    endpoint: endpoint.href,
    observedAt: new Date().toISOString(),
    serviceDigest: args["service-digest"],
    resourceDigest: `sha256:${resourceDigest}`,
    serviceVersion: ready.serviceVersion,
    formatterVersion: ready.formatterVersion,
    pluginVersion: args["plugin-version"],
    protocolVersion: transport.protocolVersion,
    toolSchemaVersion: ready.toolSchemaVersion,
    tools: tools.map((tool) => tool.name).toSorted(),
    resourceUri,
  };

  if (receipt.tools.join(",") !== "format_text,open_reader") {
    throw new Error(`Unexpected tools: ${receipt.tools.join(", ")}`);
  }

  await writeFile(args.output, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
} finally {
  await client.close();
}
