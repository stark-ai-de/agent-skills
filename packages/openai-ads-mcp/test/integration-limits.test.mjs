import assert from "node:assert/strict";
import test from "node:test";
import { createApplication } from "../src/http.mjs";
import { MCP_REQUEST_BYTES, ADS_RESPONSE_BYTES } from "../src/http-limits.mjs";
import { fixture, waitForPendingCampaigns } from "./helpers/integration.mjs";
import {
  integrationAuthorization,
  connect,
  fields,
  postForm,
} from "./helpers/integration-auth.mjs";
import { rpcRequest, rpc, openResponses } from "./helpers/integration-rpc.mjs";

const { origin } = integrationAuthorization;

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
        rpcRequest(
          session.access_token,
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "ads_list_campaigns", arguments: { expected_account_id: "adacct_a" } },
          }),
        ),
      );

    const open = [];

    try {
      await openResponses(call, [app, second], open);

      await waitForPendingCampaigns(pending);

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
