import { promisify } from "node:util";
import { setTimeout as waitForTimeout } from "node:timers/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { request as nodeRequest } from "node:http";
import { createApplication } from "../src/http.mjs";
import { MCP_REQUEST_BYTES, MCP_RESPONSE_BYTES, ADS_RESPONSE_BYTES } from "../src/http-limits.mjs";
import { createNodeServer } from "../src/server.mjs";
import { countLeases, createTestStore } from "./helpers/database.mjs";
import { createMockAdsService } from "./helpers/ads-client.mjs";

const origin = "https://ads.example.test";
const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
const verifier = "test-pkce-proof-".repeat(5);

const fields = (html) =>
  Object.fromEntries(
    [...html.matchAll(/<input type="hidden" name="(?<name>[^"]+)" value="(?<value>[^"]*)"/gu)].map(
      (match) => [match[1], match[2]],
    ),
  );

const fixture = async function fixture(
  t,
  { blockCampaigns = false, responsePadding = 0, ...applicationOptions } = {},
) {
  const { calls, pending, fetchImpl } = createMockAdsService({ blockCampaigns, responsePadding });

  const config = {
    publicOrigin: origin,
    allowedOrigins: [origin, "https://chatgpt.com"],
    oauthClients: [{ clientId: "chatgpt", redirectUris: [redirectUri] }],
    allowHttpLocalhost: false,
    openaiAppsChallenge: "synthetic-challenge",
    port: 8789,
    host: "127.0.0.1",
    cronSecret: "synthetic-cron-secret-".repeat(3),
  };

  const database = await createTestStore(t);
  const { store } = database;

  const application = await createApplication({ config, store, fetchImpl, ...applicationOptions });
  t.after(() => application.close());

  return { application, config, calls, pending, database, fetchImpl };
};

const postForm = async function postForm(app, path, values, cookie) {
  return app.handle(
    new Request(`${origin}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(cookie && { cookie, origin }),
      },
      body: new URLSearchParams(values),
    }),
  );
};

const connect = async function connect(app, key, write = true) {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: "chatgpt",
    redirect_uri: redirectUri,
    resource: `${origin}/mcp`,
    scope: "ads:read ads:write offline_access",
    state: randomBytes(16).toString("hex"),
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });

  const first = await app.handle(new Request(`${origin}/oauth/authorize?${query}`));
  assert.equal(first.status, 200, await first.clone().text());
  assert.equal(first.headers.get("referrer-policy"), "same-origin");
  const [cookie] = first.headers.getSetCookie()[0].split(";");

  const keyStep = await postForm(
    app,
    "/oauth/authorize",
    { ...fields(await first.text()), api_key: key },
    cookie,
  );

  assert.equal(keyStep.status, 200, await keyStep.clone().text());
  assert.equal(keyStep.headers.get("referrer-policy"), "same-origin");

  const approved = await postForm(
    app,
    "/oauth/authorize",
    { ...fields(await keyStep.text()), decision: "approve", allow_write: write ? "yes" : "" },
    cookie,
  );

  assert.equal(approved.status, 303, await approved.clone().text());
  const callback = new URL(approved.headers.get("location"));

  const exchanged = await postForm(app, "/oauth/token", {
    grant_type: "authorization_code",
    code: callback.searchParams.get("code"),
    client_id: "chatgpt",
    redirect_uri: redirectUri,
    resource: `${origin}/mcp`,
    code_verifier: verifier,
  });

  assert.equal(exchanged.status, 200, await exchanged.clone().text());

  return { ...(await exchanged.json()), cookie };
};

const rpcRequest = function rpcRequest(token, body) {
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

const readRpc = async function readRpc(response) {
  const text = await response.text();
  assert.equal(response.status, 200, text);
  const line = text.split("\n").find((value) => value.startsWith("data:"));

  return JSON.parse(line ? line.slice(5).trim() : text);
};

const rpc = async function rpc(app, token, method, params = {}) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

  return readRpc(await app.handle(rpcRequest(token, body)));
};

test("real OAuth-to-MCP path discovers tools, reads the connected account and enforces read-only scope", async (t) => {
  const { application: app, calls } = await fixture(t);
  const anonymous = await app.handle(new Request(`${origin}/mcp`, { method: "POST" }));
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("www-authenticate"), /oauth-protected-resource\/mcp/u);

  const discoveryResponse = await app.handle(
    new Request(`${origin}/.well-known/oauth-protected-resource/mcp`),
  );
  const discovery = await discoveryResponse.json();

  assert.equal(discovery.resource, `${origin}/mcp`);
  assert.equal(calls.length, 0);
  const session = await connect(app, "synthetic-advertiser-key-a", false);

  const init = await rpc(app, session.access_token, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "integration-test", version: "1" },
  });

  assert.equal(init.result.serverInfo.name, "stark-ai-ads");
  const {
    result: { tools },
  } = await rpc(app, session.access_token, "tools/list");
  assert.ok(tools.some((tool) => tool.name === "ads_submit_bulk_job"));
  assert.ok(tools.some((tool) => tool.name === "ads_create_conversion_key"));

  const { result: summary } = await rpc(app, session.access_token, "tools/call", {
    name: "ads_get_account",
  });

  const expectedSummary = { id: "adacct_a", currency_code: "EUR", timezone: "Europe/Berlin" };

  for (const output of [summary.structuredContent, JSON.parse(summary.content[0].text)]) {
    assert.deepEqual(output.account, expectedSummary);
    assert.deepEqual(output.data, expectedSummary);
    assert.doesNotMatch(JSON.stringify(output), /Fixture Legal Name|private-preview/u);
  }

  const report = await rpc(app, session.access_token, "tools/call", {
    name: "ads_list_campaigns",
    arguments: { expected_account_id: "adacct_a" },
  });

  assert.equal(report.result.structuredContent.data.data[0].id, "campaign_a");

  const write = await rpc(app, session.access_token, "tools/call", {
    name: "ads_create_campaign",
    arguments: {
      expected_account_id: "adacct_a",
      idempotency_key: "test-campaign-1",
      body: {
        name: "Test campaign",
        status: "paused",
        budget: { daily_spend_limit_micros: 1_000_000 },
      },
    },
  });

  assert.equal(write.result.structuredContent.error.code, "insufficient_scope");
  assert.equal(calls.filter((call) => call.method === "POST").length, 0);
});

const campaignWrite = {
  name: "ads_create_campaign",
  arguments: {
    expected_account_id: "adacct_a",
    idempotency_key: "revocation-test-campaign",
    body: {
      name: "Test campaign",
      status: "paused",
      budget: { daily_spend_limit_micros: 1_000_000 },
    },
  },
};

const revokeFromPeer = async function revokeFromPeer(database, token) {
  const peer = await database.openStore();
  await peer.revoke({ token, clientId: "chatgpt" });
};

test(
  "revocation during MCP body read prevents every Ads API request",
  { timeout: 5000 },
  async (t) => {
    const { application, database, calls } = await fixture(t);
    const { access_token: token } = await connect(application, "synthetic-advertiser-key-a");
    const before = calls.length;
    const reading = Promise.withResolvers();
    const resume = Promise.withResolvers();

    const body = new ReadableStream(
      {
        async pull(controller) {
          reading.resolve();
          await resume.promise;
          controller.enqueue(
            new TextEncoder().encode(
              JSON.stringify({
                id: 1,
                jsonrpc: "2.0",
                method: "tools/call",
                params: campaignWrite,
              }),
            ),
          );
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );

    const response = application.handle(rpcRequest(token, body));

    try {
      await reading.promise;
      await revokeFromPeer(database, token);
    } finally {
      resume.resolve();
    }

    const {
      result: { structuredContent: result },
    } = await readRpc(await response);
    assert.equal(result.error.code, "authorization_changed");
    assert.equal(result.error.uncertain, false);
    assert.equal(calls.length, before);
  },
);

test(
  "revocation can finish during preflight and blocks the following write",
  { timeout: 10_000 },
  async (t) => {
    const { application, database, config, fetchImpl, calls } = await fixture(t);
    const { access_token: token } = await connect(application, "synthetic-advertiser-key-a");
    const dispatched = Promise.withResolvers();
    const resume = Promise.withResolvers();

    const peer = await createApplication({
      config,
      store: await database.openStore(),
      async fetchImpl(url, init) {
        const response = await fetchImpl(url, init);

        if (url.pathname === "/v1/ad_account") {
          dispatched.resolve();
          await resume.promise;
        }

        return response;
      },
    });

    t.after(() => peer.close());
    const write = rpc(peer, token, "tools/call", campaignWrite);

    try {
      await dispatched.promise;
      await revokeFromPeer(database, token);
    } finally {
      resume.resolve();
    }

    const {
      result: { structuredContent: result },
    } = await write;
    assert.equal(result.error.code, "authorization_changed");
    assert.equal(result.error.uncertain, false);
    assert.equal(calls.filter(({ method }) => method === "POST").length, 0);
  },
);

test(
  "campaign targeting leases cover readback across instances and grants",
  { timeout: 5000 },
  async (t) => {
    const { application, database, config, fetchImpl } = await fixture(t);
    const first = await connect(application, "synthetic-advertiser-key-a");
    const second = await connect(application, "synthetic-advertiser-key-a");
    const readingBack = Promise.withResolvers();
    const resume = Promise.withResolvers();
    let campaign = { id: "campaign_a", targeting: { locations: { countries: ["US"] } } };
    let writes = 0;

    const fetchCampaign = async (url, init) => {
      if (url.pathname !== "/v1/campaigns/campaign_a") {
        return fetchImpl(url, init);
      }

      if (init.method !== "GET") {
        writes += 1;
        campaign = { ...campaign, ...JSON.parse(init.body) };
      } else if (writes === 1) {
        readingBack.resolve();
        await resume.promise;
      }

      return Response.json(campaign);
    };

    const peers = await Promise.all(
      [1, 2].map(async () =>
        createApplication({
          config,
          store: await database.openStore(),
          fetchImpl: fetchCampaign,
        }),
      ),
    );

    t.after(() => Promise.all(peers.map((peer) => peer.close())));

    const update = async (peer, session, targeting, replace_targeting = false) => {
      const {
        result: { structuredContent },
      } = await rpc(peer, session.access_token, "tools/call", {
        name: "ads_update_campaign",
        arguments: {
          expected_account_id: "adacct_a",
          campaign_id: campaign.id,
          replace_targeting,
          body: { targeting },
        },
      });

      return structuredContent;
    };

    const partial = update(peers[0], first, { platforms: { included: ["desktop_web"] } });

    try {
      await readingBack.promise;

      await Promise.all(
        [{ platforms: { included: ["web"] } }, null].map(async (targeting) => {
          const competing = await update(peers[1], second, targeting, true);
          assert.equal(competing.error.code, "targeting_busy");
        }),
      );

      assert.equal(writes, 1);
    } finally {
      resume.resolve();
    }

    const {
      verification: { status: partialStatus },
    } = await partial;
    assert.deepEqual(
      [partialStatus, campaign.targeting.locations],
      ["read_back", { countries: ["US"] }],
    );
    const {
      verification: { status: clearStatus },
    } = await update(peers[1], second, null, true);
    assert.deepEqual([clearStatus, campaign.targeting], ["read_back", null]);
  },
);

test("public OAuth endpoints accept only allowlisted browser POST preflights", async (t) => {
  const { application: app, calls } = await fixture(t);
  const browserOrigin = "https://chatgpt.com";

  await Promise.all(
    ["/oauth/token", "/oauth/revoke"].map(async (path) => {
      const preflight = (requestOrigin, method = "POST") =>
        app.handle(
          new Request(`${origin}${path}`, {
            method: "OPTIONS",
            headers: {
              ...(requestOrigin && { origin: requestOrigin }),
              "access-control-request-method": method,
              "access-control-request-headers": "content-type",
            },
          }),
        );

      const allowed = await preflight(browserOrigin);
      assert.equal(allowed.status, 204);
      assert.equal(allowed.headers.get("access-control-allow-origin"), browserOrigin);
      assert.equal(allowed.headers.get("access-control-allow-methods"), "POST, OPTIONS");
      assert.equal(allowed.headers.get("access-control-allow-headers"), "Content-Type");
      assert.equal(allowed.headers.has("access-control-allow-credentials"), false);
      assert.match(allowed.headers.get("vary"), /Access-Control-Request-Method/u);
      const rejected = await Promise.all([preflight(browserOrigin, "DELETE"), preflight(null)]);
      assert.deepEqual(
        rejected.map(({ status }) => status),
        [400, 400],
      );

      await Promise.all(
        ["null", "https://evil.example"].map(async (requestOrigin) => {
          const blocked = await preflight(requestOrigin);
          assert.equal(blocked.status, 403);
          assert.equal(blocked.headers.has("access-control-allow-origin"), false);
        }),
      );
    }),
  );

  const denied = await app.handle(
    new Request(`${origin}/oauth/token`, {
      method: "POST",
      headers: {
        origin: browserOrigin,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: "chatgpt",
        resource: `${origin}/mcp`,
        redirect_uri: redirectUri,
        code: "synthetic-invalid-code",
        code_verifier: verifier,
      }),
    }),
  );

  const { error } = await denied.json();
  assert.deepEqual([denied.status, error], [400, "invalid_grant"]);
  assert.equal(denied.headers.get("x-ads-oauth-error"), "invalid_grant");
  assert.equal(denied.headers.get("access-control-allow-origin"), browserOrigin);
  assert.equal(calls.length, 0);
});

test("allowed browser origins can preflight and call modern MCP with required metadata headers", async (t) => {
  const { application: app, calls } = await fixture(t);
  const browserOrigin = "https://chatgpt.com";

  const requestedHeaders = [
    "authorization",
    "content-type",
    "mcp-protocol-version",
    "mcp-method",
    "mcp-name",
  ];

  const preflight = await app.handle(
    new Request(`${origin}/mcp`, {
      method: "OPTIONS",
      headers: {
        origin: browserOrigin,
        "access-control-request-method": "POST",
        "access-control-request-headers": requestedHeaders.join(", "),
      },
    }),
  );

  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), browserOrigin);

  const allowedHeaders = preflight.headers
    .get("access-control-allow-headers")
    .toLowerCase()
    .split(/,\s*/u);

  for (const header of requestedHeaders) {
    assert.ok(allowedHeaders.includes(header), header);
  }

  const session = await connect(app, "synthetic-advertiser-key-a", false);

  const modern = async function modern(method, params = {}, headers = {}) {
    return app.handle(
      new Request(`${origin}/mcp`, {
        method: "POST",
        headers: {
          origin: browserOrigin,
          authorization: `Bearer ${session.access_token}`,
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
  };

  const result = async function result(response) {
    const text = await response.text();
    assert.equal(response.status, 200, text);
    assert.equal(response.headers.get("access-control-allow-origin"), browserOrigin);
    const line = text.split("\n").find((value) => value.startsWith("data:"));

    return JSON.parse(line ? line.slice(5).trim() : text).result;
  };

  const discovery = await result(await modern("server/discover"));
  assert.ok(discovery.supportedVersions.includes("2026-07-28"));
  assert.equal(discovery._meta["io.modelcontextprotocol/serverInfo"].name, "stark-ai-ads");

  const params = {
    name: "ads_list_campaigns",
    arguments: { expected_account_id: "adacct_a" },
  };

  const report = await result(await modern("tools/call", params));
  assert.equal(report.structuredContent.data.data[0].id, "campaign_a");
  const before = calls.length;
  const mismatch = await modern("tools/call", params, { "mcp-name": "ads_create_campaign" });
  const {
    error: { code },
  } = await mismatch.json();
  assert.deepEqual([mismatch.status, code], [400, -32_020]);
  assert.equal(calls.length, before);

  const blocked = await app.handle(
    new Request(`${origin}/mcp`, {
      method: "OPTIONS",
      headers: { origin: "https://untrusted.example", "access-control-request-method": "POST" },
    }),
  );

  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get("access-control-allow-origin"), null);
});

test("simultaneous MCP calls remain bound to distinct OAuth principals; mismatched account is blocked", async (t) => {
  const { application: app, calls } = await fixture(t);
  const a = await connect(app, "synthetic-advertiser-key-a");
  const b = await connect(app, "synthetic-advertiser-key-b");

  const outputs = await Promise.all(
    Array.from({ length: 8 }, (_, index) => {
      const suffix = index % 2 ? "a" : "b";

      return rpc(app, suffix === "a" ? a.access_token : b.access_token, "tools/call", {
        name: "ads_list_campaigns",
        arguments: { expected_account_id: `adacct_${suffix}` },
      }).then((output) => ({ suffix, output }));
    }),
  );

  for (const { suffix, output } of outputs) {
    assert.equal(output.result.structuredContent.data.data[0].id, `campaign_${suffix}`);
  }

  const count = calls.length;

  const mismatch = await rpc(app, a.access_token, "tools/call", {
    name: "ads_list_campaigns",
    arguments: { expected_account_id: "adacct_b" },
  });

  assert.equal(mismatch.result.structuredContent.error.code, "account_mismatch");
  assert.equal(calls.length, count);
});

test("authorized writes read back state and generated secrets require the authenticated browser handoff", async (t) => {
  const { application: app } = await fixture(t);
  const session = await connect(app, "synthetic-advertiser-key-a");

  const write = await rpc(app, session.access_token, "tools/call", {
    name: "ads_create_campaign",
    arguments: {
      expected_account_id: "adacct_a",
      idempotency_key: "create-test",
      body: {
        name: "Test campaign",
        status: "paused",
        budget: { daily_spend_limit_micros: 1_000_000 },
      },
    },
  });

  assert.equal(write.result.structuredContent.verification.status, "read_back");

  const credential = await rpc(app, session.access_token, "tools/call", {
    name: "ads_create_conversion_key",
    arguments: { expected_account_id: "adacct_a", body: { name: "Test integration" } },
  });

  assert.ok(!JSON.stringify(credential).includes("generated-synthetic-capi-secret"));
  const { url } = credential.result.structuredContent.credential;
  const page = await app.handle(new Request(url, { headers: { cookie: session.cookie } }));
  const [csrfCookie] = page.headers.getSetCookie()[0].split(";");
  const html = await page.text();

  const downloaded = await postForm(
    app,
    new URL(url).pathname,
    fields(html),
    `${session.cookie}; ${csrfCookie}`,
  );

  assert.equal(downloaded.status, 200, await downloaded.clone().text());
  const { api_key } = await downloaded.json();
  assert.equal(api_key, "generated-synthetic-capi-secret");
  const { status: reusedStatus } = await app.handle(new Request(url));
  assert.equal(reusedStatus, 410);
});

test("HTTP guards reject hostile origins, encoded/oversized bodies and invalid token query strings", async (t) => {
  const { application: app } = await fixture(t);
  const session = await connect(app, "synthetic-advertiser-key-a");

  const headers = {
    authorization: `Bearer ${session.access_token}`,
    "content-type": "application/json",
  };

  const assertStatus = async (request, expected) => {
    const { status } = await app.handle(request);

    assert.equal(status, expected);
  };

  await assertStatus(
    new Request(`${origin}/mcp`, {
      method: "POST",
      headers: { ...headers, origin: "https://evil.example" },
      body: "{}",
    }),
    403,
  );
  await assertStatus(
    new Request(`${origin}/mcp`, {
      method: "POST",
      headers: { ...headers, "content-encoding": "gzip" },
      body: "{}",
    }),
    415,
  );
  await assertStatus(
    new Request(`${origin}/mcp`, {
      method: "POST",
      headers,
      body: "x".repeat(MCP_REQUEST_BYTES + 1),
    }),
    413,
  );
  await assertStatus(
    new Request(`${origin}/mcp?access_token=${session.access_token}`, {
      method: "POST",
      headers,
      body: "{}",
    }),
    400,
  );
  const health = await app.handle(new Request(`${origin}/health`));
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.equal(health.headers.get("strict-transport-security"), "max-age=31536000");
});

test("the advertised maximum audience file fits the bounded MCP envelope", async (t) => {
  const { application: app } = await fixture(t);
  const session = await connect(app, "synthetic-advertiser-key-a");

  const result = await rpc(app, session.access_token, "tools/call", {
    name: "ads_upload_audience_file",
    arguments: {
      expected_account_id: "adacct_a",
      filename: "synthetic.csv",
      mimetype: "text/csv",
      content_base64: Buffer.alloc(2 * 1024 * 1024, "a").toString("base64"),
    },
  });

  assert.equal(result.result.structuredContent.ok, true, JSON.stringify(result));
  assert.equal(result.result.structuredContent.data.file_size, 2 * 1024 * 1024);
});

test(
  "SSE cancellation cannot bypass six shared operations across separate application instances",
  { timeout: 10_000 },
  async (t) => {
    const {
      application: app,
      pending,
      calls,
      database,
      config,
      fetchImpl,
    } = await fixture(t, { blockCampaigns: true });

    const second = await createApplication({
      config,
      store: await database.openStore(),
      fetchImpl,
    });

    t.after(() => second.close());
    const session = await connect(app, "synthetic-advertiser-key-a");

    const call = (target = app) =>
      target.handle(
        new Request(`${origin}/mcp`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${session.access_token}`,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2025-11-25",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "ads_list_campaigns", arguments: { expected_account_id: "adacct_a" } },
          }),
        }),
      );

    const open = [];

    try {
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, async (_, index) => {
          const response = await call(index % 2 ? second : app);
          open[index] = response;
          assert.equal(response.status, 200);
        }),
      );

      const failure = results.find((result) => result.status === "rejected");

      if (failure) {
        throw failure.reason;
      }

      for (let attempt = 0; pending.length < 6 && attempt < 100; attempt += 1) {
        await waitForTimeout(10);
      }

      const pendingCount = pending.length;
      const { status } = await call(second);
      assert.deepEqual([pendingCount, status], [6, 429]);
      await open[0].body.cancel();
      const afterCancel = await call(second);
      assert.equal(afterCancel.status, 200);
      assert.match(await afterCancel.text(), /rate_limited/u);
      assert.equal(calls.filter((entry) => entry.path === "/v1/campaigns").length, 6);
    } finally {
      for (const resolve of pending) {
        resolve();
      }

      await Promise.all([
        open[0]?.body?.cancel(),
        ...open.slice(1).map((response) => response.text()),
      ]);
    }
  },
);

// First case exceeds the combined result limit after readback. The second exceeds
// the upstream limit in a single API response.
for (const responsePadding of [600 * 1024, ADS_RESPONSE_BYTES + 1]) {
  test(`oversized write result (${responsePadding} bytes) retains an uncertain outcome`, async (t) => {
    const { application: app, calls } = await fixture(t, { responsePadding });
    const session = await connect(app, "synthetic-advertiser-key-a");

    const result = await rpc(app, session.access_token, "tools/call", {
      name: "ads_create_campaign",
      arguments: {
        expected_account_id: "adacct_a",
        idempotency_key: `bounded-${responsePadding}`,
        body: {
          name: "Bounded result",
          status: "paused",
          budget: { daily_spend_limit_micros: 1_000_000 },
        },
      },
    });

    assert.equal(result.result.structuredContent.error.code, "response_too_large");
    assert.equal(result.result.structuredContent.error.uncertain, true);
    assert.match(
      result.result.structuredContent.error.message,
      /Inspect resource\/job state before any retry/u,
    );
    assert.equal(calls.filter((call) => call.method === "POST").length, 1);
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 10_000);
  });
}

const deadlinePrincipal = {
  grantId: "synthetic-deadline-grant",
  accountId: "adacct_a",
  apiKey: "synthetic-advertiser-key-a",
  scopes: ["ads:read"],
};

const deadlineAuth = {
  handle: async () => null,
  async authenticate(_request, beforeUnlock) {
    beforeUnlock?.(deadlinePrincipal);

    return deadlinePrincipal;
  },
};

const deadlineConfig = { publicOrigin: origin, allowedOrigins: [origin] };

const deadlineRequest = () =>
  new Request(`${origin}/mcp`, {
    method: "POST",
    headers: {
      authorization: "Bearer synthetic",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "ads_list_campaigns",
        arguments: { expected_account_id: "adacct_a" },
      },
    }),
  });

test(
  "the operation deadline bounds the entire account-check plus resource call",
  { timeout: 5000 },
  async (t) => {
    const database = await createTestStore(t);
    const paths = [];
    let aborts = 0;

    const app = await createApplication({
      config: deadlineConfig,
      store: database.store,
      auth: deadlineAuth,
      requestTimeoutMs: 2000,
      operationTimeoutMs: 250,
      fetchImpl: async (url, { signal }) => {
        paths.push(url.pathname);

        try {
          await waitForTimeout(160, undefined, { signal });
        } catch (error) {
          if (signal.aborted) {
            aborts += 1;
            throw signal.reason;
          }

          throw error;
        }

        return Response.json(
          url.pathname === "/v1/ad_account"
            ? { id: "adacct_a", currency_code: "EUR", timezone: "Europe/Berlin" }
            : { data: [], has_more: false },
        );
      },
    });

    t.after(() => app.close());
    const response = await app.handle(deadlineRequest());
    const output = await response.text();
    assert.match(output, /transport_error/u);
    assert.deepEqual(paths, ["/v1/ad_account", "/v1/campaigns"]);
    assert.equal(aborts, 1);
    assert.equal(await countLeases(database), 0);
  },
);

test(
  "a request lease acquired after its deadline is released once without starting Ads work",
  { timeout: 5000 },
  async (t) => {
    const database = await createTestStore(t);
    const { promise: gate, resolve: resumeAcquire } = Promise.withResolvers();

    const { promise: acquiredPromise, resolve: acquired } = Promise.withResolvers();

    let releases = 0;
    const { promise: releasedPromise, resolve: released } = Promise.withResolvers();

    let upstream = 0;

    const store = {
      ...database.store,
      async acquireLease(input) {
        const id = await database.store.acquireLease(input);
        acquired();
        await gate;

        return id;
      },
      async releaseLease(id) {
        releases += 1;
        await database.store.releaseLease(id);
        released();
      },
    };

    const app = await createApplication({
      config: deadlineConfig,
      store,
      auth: deadlineAuth,
      requestTimeoutMs: 150,
      operationTimeoutMs: 100,
      fetchImpl: async () => {
        upstream += 1;
        throw new Error("Must not start after deadline.");
      },
    });

    t.after(() => app.close());
    // A referenced timer models a pending database acquisition keeping the process alive.
    const keepAlive = setTimeout(() => resumeAcquire(), 2000);

    try {
      const responsePromise = app.handle(deadlineRequest());
      await acquiredPromise;
      const response = await responsePromise;
      assert.equal(response.status, 504);
      assert.match(await response.text(), /timed out/u);
      assert.equal(await countLeases(database), 1);
      resumeAcquire();
      await releasedPromise;
      assert.equal(releases, 1);
      assert.equal(upstream, 0);
      assert.equal(await countLeases(database), 0);
    } finally {
      clearTimeout(keepAlive);
      resumeAcquire();
    }
  },
);

test(
  "response deadlines and byte limits do not wait for an unresponsive stream cancellation hook",
  { timeout: 5000 },
  async (t) => {
    const database = await createTestStore(t);
    let cancellations = 0;

    const app = await createApplication({
      config: deadlineConfig,
      store: database.store,
      requestTimeoutMs: 200,
      operationTimeoutMs: 100,
      auth: {
        handle: async (request) =>
          new Response(
            new ReadableStream({
              start(controller) {
                if (new URL(request.url).pathname === "/oversize") {
                  controller.enqueue(new Uint8Array(MCP_RESPONSE_BYTES + 1));
                }
              },
              cancel() {
                cancellations += 1;

                return Promise.withResolvers().promise;
              },
            }),
          ),
      },
    });

    t.after(() => app.close());
    const keepAlive = setTimeout(() => {}, 2000);

    try {
      const oversized = await app.handle(new Request(`${origin}/oversize`));
      await assert.rejects(oversized.text(), /delivery limit/u);
      const silent = await app.handle(new Request(`${origin}/silent`));
      await assert.rejects(silent.text(), /timed out/u);
      assert.equal(cancellations, 2);
    } finally {
      clearTimeout(keepAlive);
    }
  },
);

test("native HTTP adapter rejects host spoofing and replaces caller-supplied proxy identity", async (t) => {
  const config = { publicOrigin: origin };
  let observed;

  const server = createNodeServer({
    config,
    application: {
      handle: async (request) => {
        observed = request;

        return new Response("ok", {
          headers: [
            ["set-cookie", "first=1; Path=/"],
            ["set-cookie", "second=2; Path=/"],
          ],
        });
      },
    },
  });

  await promisify(server.listen).call(server, 0, "127.0.0.1");
  t.after(() => promisify(server.close).call(server));

  const send = async (host) => {
    const { promise, resolve, reject } = Promise.withResolvers();

    const req = nodeRequest(
      {
        hostname: "127.0.0.1",
        port: server.address().port,
        path: "/",
        headers: { host, "x-ads-client-address": "attacker", "x-forwarded-for": "attacker" },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res));
      },
    );

    req.on("error", reject);
    req.end();

    return promise;
  };

  const { statusCode } = await send("evil.example");
  assert.equal(statusCode, 400);
  const response = await send("ads.example.test");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.headers["set-cookie"], ["first=1; Path=/", "second=2; Path=/"]);
  assert.equal(observed.headers.get("x-ads-client-address"), "127.0.0.1");
  assert.equal(observed.headers.get("x-forwarded-for"), null);
});
