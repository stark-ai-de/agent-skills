import assert from "node:assert/strict";
import test from "node:test";

import { createApplication } from "../src/http.mjs";

import { fixture } from "./helpers/integration.mjs";
import {
  integrationAuthorization,
  assertProtectedResourceDiscovery,
  connect,
} from "./helpers/integration-auth.mjs";
import { rpcRequest, readRpc, rpc, assertAdsToolDiscovery } from "./helpers/integration-rpc.mjs";
import {
  browserOrigin,
  preflight,
  assertOAuthPreflight,
  modernCaller,
  browserResult,
} from "./helpers/browser.mjs";
import { targetingFixture } from "./helpers/targeting.mjs";

const { origin, redirectUri, verifier } = integrationAuthorization;

test("real OAuth-to-MCP path discovers tools, reads the connected account and enforces read-only scope", async (t) => {
  const { application: app, calls } = await fixture(t);
  await assertProtectedResourceDiscovery(app, calls);
  const session = await connect(app, "synthetic-advertiser-key-a", false);

  await assertAdsToolDiscovery(app, session.access_token);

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
    const { peers, first, second, update, state } = await targetingFixture(t);
    const { readingBack, resume } = state;

    const partial = update(peers[0], first, { platforms: { included: ["desktop_web"] } });

    try {
      await readingBack.promise;

      await Promise.all(
        [{ platforms: { included: ["web"] } }, null].map(async (targeting) => {
          const competing = await update(peers[1], second, targeting, true);
          assert.equal(competing.error.code, "targeting_busy");
        }),
      );

      assert.equal(state.writes, 1);
    } finally {
      resume.resolve();
    }

    const {
      verification: { status: partialStatus },
    } = await partial;

    assert.deepEqual(
      [partialStatus, state.campaign.targeting.locations],
      ["read_back", { countries: ["US"] }],
    );

    const {
      verification: { status: clearStatus },
    } = await update(peers[1], second, null, true);

    assert.deepEqual([clearStatus, state.campaign.targeting], ["read_back", null]);
  },
);

test("public OAuth endpoints accept only allowlisted browser POST preflights", async (t) => {
  const { application: app, calls } = await fixture(t);

  await Promise.all(
    ["/oauth/token", "/oauth/revoke"].map((path) => assertOAuthPreflight(app, path)),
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

  await t.test("preflight permits all MCP metadata headers", async () => {
    const requestedHeaders = [
      "authorization",
      "content-type",
      "mcp-protocol-version",
      "mcp-method",
      "mcp-name",
    ];

    const allowed = await preflight(app, "/mcp", { headers: requestedHeaders.join(", ") });

    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get("access-control-allow-origin"), browserOrigin);

    const allowedHeaders = allowed.headers
      .get("access-control-allow-headers")
      .toLowerCase()
      .split(/,\s*/u);

    assert.deepEqual(
      requestedHeaders.filter((header) => !allowedHeaders.includes(header)),
      [],
    );
  });

  const session = await connect(app, "synthetic-advertiser-key-a", false);

  const modern = modernCaller(app, session.access_token);

  const discovery = await browserResult(await modern("server/discover"));
  assert.ok(discovery.supportedVersions.includes("2026-07-28"));
  assert.equal(discovery._meta["io.modelcontextprotocol/serverInfo"].name, "stark-ai-ads");

  const params = {
    name: "ads_list_campaigns",
    arguments: { expected_account_id: "adacct_a" },
  };

  const report = await browserResult(await modern("tools/call", params));
  assert.equal(report.structuredContent.data.data[0].id, "campaign_a");
  const before = calls.length;
  const mismatch = await modern("tools/call", params, { "mcp-name": "ads_create_campaign" });

  const {
    error: { code },
  } = await mismatch.json();

  assert.deepEqual([mismatch.status, code], [400, -32_020]);
  assert.equal(calls.length, before);

  const blocked = await preflight(app, "/mcp", { origin: "https://untrusted.example" });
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
