import assert from "node:assert/strict";
import { integrationAuthorization } from "./integration-auth.mjs";

const { origin } = integrationAuthorization;

export const rpcRequest = function rpcRequest(token, body) {
  return new Request(`${origin}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    body,
    ...(body instanceof ReadableStream && { duplex: "half" }),
  });
};

export const readRpc = async function readRpc(response) {
  const text = await response.text();
  assert.equal(response.status, 200, text);
  const line = text.split("\n").find((value) => value.startsWith("data:"));

  return JSON.parse(line ? line.slice(5).trim() : text);
};

export const rpc = async function rpc(app, token, method, params = {}) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

  return readRpc(await app.handle(rpcRequest(token, body)));
};

export const openResponses = async (call, targets, open) => {
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, async (_, index) => {
      const response = await call(targets[index % targets.length]);
      open[index] = response;
      assert.equal(response.status, 200);
    }),
  );

  const failure = results.find((result) => result.status === "rejected");

  if (failure) {
    throw failure.reason;
  }
};

export const assertAdsToolDiscovery = async (app, token) => {
  const init = await rpc(app, token, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "integration-test", version: "1" },
  });

  assert.equal(init.result.serverInfo.name, "stark-ai-ads");

  const {
    result: { tools },
  } = await rpc(app, token, "tools/list");

  assert.ok(tools.some((tool) => tool.name === "ads_submit_bulk_job"));
  assert.ok(tools.some((tool) => tool.name === "ads_create_conversion_key"));
};
