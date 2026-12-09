import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

import { protectedVercelRequest } from "./protected-vercel-request.mjs";

const readReady = async (endpoint, request) => {
  const response = await request(new URL("readyz", endpoint), {
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  assert.equal(response.status, 200, "Reader readiness failed");

  return response.json();
};

const assertDeployment = (ready, expected) => {
  assert.equal(ready.ready, true);
  assert.equal(ready.toolSchemaVersion, 1);
  assert.match(ready.resourceUri, /^ui:\/\/stark-ai-focus\/reader\/\d+\.\d+\.\d+\.html$/u);
  assert.match(ready.resourceDigest, /^[a-f0-9]{64}$/u);
  assert.match(expected.deploymentId, /^dpl_[a-zA-Z0-9]+$/u);
  assert.match(expected.sourceRevision, /^[a-f0-9]{40}$/u);

  if (expected.serviceDigest) {
    assert.match(expected.serviceDigest, /^sha256:[a-f0-9]{64}$/u);
  }

  for (const field of [
    "deploymentId",
    "sourceRevision",
    ...(expected.serviceDigest ? ["serviceDigest"] : []),
  ]) {
    assert.equal(ready[field], expected[field], `Unexpected deployed ${field}`);
  }
};

const verifyResources = async (client, resources) => {
  const listed = await client.listResources();

  const readAsset = async ([uri, expected]) => {
    assert.ok(
      listed.resources.some((item) => item.uri === uri),
      `Missing retained Reader ${uri}`,
    );
    const { contents } = await client.readResource({ uri });
    const asset = contents.find((item) => item.uri === uri);
    assert.equal(asset?.mimeType, "text/html;profile=mcp-app");
    assert.equal(createHash("sha256").update(asset.text).digest("hex"), expected);
  };

  await Promise.all(Object.entries(resources).map(readAsset));
};

const observeReader = async (client, ready, resources) => {
  const { tools } = await client.listTools();
  const names = tools.map(({ name }) => name).toSorted();
  assert.deepEqual(names, ["format_text", "open_reader"]);
  const reader = tools.find(({ name }) => name === "open_reader");
  assert.equal(reader._meta?.ui?.resourceUri, ready.resourceUri);
  assert.equal(
    resources[ready.resourceUri],
    ready.resourceDigest,
    "Unexpected current Reader bytes",
  );
  await verifyResources(client, resources);

  const markdown = "Reading helps";
  const formatted = await client.callTool({ name: "format_text", arguments: { markdown } });

  const original = await client.callTool({
    name: "open_reader",
    arguments: { markdown, options: { enabled: false } },
  });

  for (const result of [formatted, original]) {
    assert.equal(result.structuredContent?.ok, true);
    assert.equal(result.structuredContent.schemaVersion, 1);
    assert.equal(result.structuredContent.serviceVersion, ready.serviceVersion);
    assert.equal(result.structuredContent.formatterVersion, ready.formatterVersion);
  }

  assert.equal(formatted.structuredContent.markdown, "**Read**ing **hel**ps");
  assert.equal(original.structuredContent.markdown, markdown);
  assert.equal(original.structuredContent.skippedReason, "disabled");

  return names;
};

export const qualifyEndpoint = async (endpoint, expected, request = fetch) => {
  const url = new URL(endpoint);
  assert.ok(["/mcp", "/focus/mcp"].includes(url.pathname));
  assert.equal(url.href, url.origin + url.pathname);
  assert.equal(url.protocol, "https:");
  const ready = await readReady(url, request);
  assertDeployment(ready, expected);

  const retained = JSON.parse(
    await readFile(new URL("../resources/retained.json", import.meta.url), "utf-8"),
  );

  const client = new Client({ name: "focus-mcp-qualification", version: "1.0.0" });

  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { redirect: "error" },
    fetch: request,
  });

  try {
    await client.connect(transport);

    if (expected.live) {
      return ready;
    }

    const tools = await observeReader(client, ready, retained);
    assert.deepEqual(
      await readReady(url, request),
      ready,
      "Reader deployment changed during qualification",
    );

    return {
      kind: "deployment",
      endpoint,
      deploymentUrl: expected.deploymentUrl,
      deploymentId: ready.deploymentId,
      sourceRevision: ready.sourceRevision,
      serviceDigest: ready.serviceDigest,
      serviceVersion: ready.serviceVersion,
      formatterVersion: ready.formatterVersion,
      lockDigest: ready.lockDigest,
      sdk: ready.sdk,
      toolSchemaVersion: ready.toolSchemaVersion,
      protocolVersion: transport.protocolVersion,
      resourceUri: ready.resourceUri,
      resourceDigest: `sha256:${ready.resourceDigest}`,
      tools,
      observedAt: new Date().toISOString(),
    };
  } finally {
    await client.close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const options = Object.fromEntries(
    ["endpoint", "deploymentUrl", "deploymentId", "serviceDigest", "sourceRevision", "output"].map(
      (key) => [key, { type: "string" }],
    ),
  );

  const { values } = parseArgs({
    options: { ...options, protected: { type: "boolean" }, live: { type: "boolean" } },
  });

  const request = values.protected ? protectedVercelRequest(values.deploymentUrl) : fetch;
  const receipt = await qualifyEndpoint(values.endpoint, values, request);
  await writeFile(values.output, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
}
