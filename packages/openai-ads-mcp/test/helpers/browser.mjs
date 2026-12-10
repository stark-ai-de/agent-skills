import assert from "node:assert/strict";
import { integrationAuthorization } from "./integration-auth.mjs";
import { readRpc } from "./integration-rpc.mjs";

const { origin } = integrationAuthorization;
export const browserOrigin = "https://chatgpt.com";

export const preflight = (
  app,
  path,
  { origin: requestOrigin = browserOrigin, method = "POST", headers = "content-type" } = {},
) =>
  app.handle(
    new Request(`${origin}${path}`, {
      method: "OPTIONS",
      headers: {
        ...(requestOrigin && { origin: requestOrigin }),
        "access-control-request-method": method,
        "access-control-request-headers": headers,
      },
    }),
  );

export const assertOAuthPreflight = async (app, path) => {
  const allowed = await preflight(app, path);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("access-control-allow-origin"), browserOrigin);
  assert.equal(allowed.headers.get("access-control-allow-methods"), "POST, OPTIONS");
  assert.equal(allowed.headers.get("access-control-allow-headers"), "Content-Type");
  assert.equal(allowed.headers.has("access-control-allow-credentials"), false);
  assert.match(allowed.headers.get("vary"), /Access-Control-Request-Method/u);

  const rejected = await Promise.all([
    preflight(app, path, { method: "DELETE" }),
    preflight(app, path, { origin: null }),
  ]);

  assert.deepEqual(
    rejected.map(({ status }) => status),
    [400, 400],
  );

  await Promise.all(
    ["null", "https://evil.example"].map(async (requestOrigin) => {
      const blocked = await preflight(app, path, { origin: requestOrigin });
      assert.equal(blocked.status, 403);
      assert.equal(blocked.headers.has("access-control-allow-origin"), false);
    }),
  );
};

export const modernCaller =
  (app, token) =>
  async (method, params = {}, headers = {}) =>
    await app.handle(
      new Request(`${origin}/mcp`, {
        method: "POST",
        headers: {
          origin: browserOrigin,
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": method,
          ...(params.name && { "mcp-name": params.name }),
          ...headers,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params: {
            ...params,
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientInfo": { name: "browser-test", version: "1" },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      }),
    );

export const browserResult = async (response) => {
  assert.equal(response.headers.get("access-control-allow-origin"), browserOrigin);
  const { result } = await readRpc(response);

  return result;
};
