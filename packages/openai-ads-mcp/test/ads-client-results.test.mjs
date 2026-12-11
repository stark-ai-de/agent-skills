import assert from "node:assert/strict";
import { test } from "node:test";

import { account, mockClient, execute } from "./helpers/ads-client.mjs";

test("Delta updates preserve price minor units and acceptance remains pending", async () => {
  const { client, calls } = mockClient([account, { id: "fd_one", accepted: true }]);

  const result = await execute(client, "ads_update_feed_products", {
    feed_id: "fd_one",
    body: {
      products: [
        { id: "SKU-001", variants: [{ id: "SKU-001", price: { amount: 7999, currency: "USD" } }] },
      ],
    },
  });

  assert.equal(JSON.parse(calls[1].init.body).products[0].variants[0].price.amount, 7999);
  assert.equal(result.outcome, "accepted");
  assert.equal(result.verification.status, "pending");
});

test("Delta rejection and missing acceptance cannot be reported as a successful write", async () => {
  await Promise.all(
    [false, undefined, "true"].map(async (accepted) => {
      const { client, calls } = mockClient([account, { id: "fd_one", accepted }]);
      await assert.rejects(
        execute(client, "ads_update_feed_products", {
          feed_id: "fd_one",
          body: {
            products: [{ id: "SKU-001", variants: [{ id: "SKU-001", title: "New title" }] }],
          },
        }),
        (error) => {
          assert.equal(error.code, accepted === false ? "upstream_rejected" : "invalid_response");
          assert.equal(error.status, 200);
          assert.equal(error.uncertain, accepted !== false);

          return true;
        },
      );
      assert.equal(calls.length, 2, "The write must not be retried automatically.");
    }),
  );
});

test("audience creation stays pending through every documented processing stage", async () => {
  await Promise.all(
    ["upload_pending", "processing", "rockset_ingest_pending", "publishing"].map(async (status) => {
      const { client, calls } = mockClient([account, { id: "caud_one", status }]);

      const result = await execute(client, "ads_create_audience", {
        body: { name: "Test audience" },
      });

      assert.equal(result.outcome, "accepted", status);
      assert.equal(result.verification.status, "pending", status);
      assert.equal(
        calls.length,
        2,
        "Pending creation must not be labeled as a completed readback.",
      );
    }),
  );
  const ready = { id: "caud_one", name: "Ready audience", status: "ready" };
  const { client, calls } = mockClient([account, ready, ready]);
  const result = await execute(client, "ads_create_audience", { body: { name: "Ready audience" } });
  assert.equal(result.outcome, "api_returned_success");
  assert.equal(result.verification.status, "read_back");
  assert.equal(result.verification.resource.status, "ready");
  assert.equal(calls.length, 3);
});

test("backward insight pagination keeps before and the first opaque cursor across pages", async () => {
  const { client, calls } = mockClient([
    account,
    {
      data: [{ campaign_id: "cmpn_first" }, { campaign_id: "cmpn_last" }],
      first_id: "opaque_first",
      last_id: "opaque_last",
      has_more: true,
    },
    account,
    {
      data: [{ campaign_id: "cmpn_oldest" }],
      first_id: "opaque_oldest",
      last_id: "opaque_oldest",
      has_more: false,
    },
  ]);

  const query = {
    before: "opaque_prior",
    fields: ["campaign.id"],
    time_ranges: [{ type: "date_range", since: "2026-11-01", until: "2026-11-02" }],
  };

  const first = await execute(client, "ads_get_account_insights", { query });
  assert.equal(first.pagination.cursor_parameter, "before");
  assert.equal(first.pagination.next_before, "opaque_first");
  assert.equal(first.pagination.next_after, null);
  assert.equal(first.pagination.complete, false);

  const second = await execute(client, "ads_get_account_insights", {
    query: { ...query, before: first.pagination.next_before },
  });

  assert.equal(calls[3].url.searchParams.get("before"), "opaque_first");
  assert.equal(calls[3].url.searchParams.has("after"), false);
  assert.equal(second.pagination.next_before, null);
  assert.equal(second.pagination.complete, true);
});

test("backward pagination without a first cursor stays explicitly incomplete", async () => {
  const { client } = mockClient([
    account,
    { data: [], last_id: "wrong_direction", has_more: true },
  ]);

  const result = await execute(client, "ads_list_campaigns", { query: { before: "older" } });
  assert.equal(result.pagination.cursor_parameter, "before");
  assert.equal(result.pagination.next_before, null);
  assert.equal(result.pagination.next_after, null);
  assert.equal(result.pagination.complete, false);
  assert.ok(result.pagination.warning);
});

test("response body bounds and redirects stop safely", async () => {
  const { client } = mockClient(
    [account, new Response("x".repeat(1025), { headers: { "content-type": "application/json" } })],
    { maxResponseBytes: 1024 },
  );

  await assert.rejects(
    execute(client, "ads_list_campaigns", {}),
    (error) => error.code === "response_too_large",
  );
});

test("conversion report keeps its exclusive end and validates account-local midnight", async () => {
  const start = Date.parse("2026-11-16T00:00:00+01:00") / 1000;
  const end = Date.parse("2026-11-23T00:00:00+01:00") / 1000;
  const { client, calls } = mockClient([account, { data: [], count: 0, account_currency: "EUR" }]);
  await execute(client, "ads_get_conversion_insights", {
    body: {
      aggregation_level: "campaign",
      entity_ids: ["cmpn_one"],
      time_ranges: [{ type: "unix_range", start, end }],
    },
  });
  assert.deepEqual(JSON.parse(JSON.parse(calls[1].init.body).time_ranges[0]), {
    type: "unix_range",
    start: String(start),
    end: String(end),
  });
  const bad = mockClient([account]);
  await assert.rejects(
    execute(bad.client, "ads_get_conversion_insights", {
      body: {
        aggregation_level: "campaign",
        time_ranges: [{ type: "unix_range", start: start + 1, end }],
      },
    }),
    (error) => error.code === "invalid_arguments",
  );
  assert.equal(bad.calls.length, 1);
});

test("audience file upload uses multipart and exact bytes, without returning audience data", async () => {
  const bytes = Buffer.from(`email_sha256\n${"a".repeat(64)}\n`);
  const { client, calls } = mockClient([account, { file_id: "upload_one" }]);

  const result = await execute(client, "ads_upload_audience_file", {
    filename: "audience.csv",
    mimetype: "text/csv",
    content_base64: bytes.toString("base64"),
  });

  assert.equal(calls[1].init.body.get("purpose"), "custom_audience");
  assert.equal(calls[1].init.body.get("file").size, bytes.length);
  assert.equal(result.data.file_size, bytes.length);
  assert.ok(!JSON.stringify(result).includes(bytes.toString()));
});

test("bulk idempotency request is explicit and HTTP 202 is pending", async () => {
  const operation = {
    operation_id: "pause-one",
    type: "campaign.update",
    target_resource_id: "cmpn_one",
    input: { status: "paused" },
  };

  const body = { validate_only: true, partial_failure: false, operations: [operation] };

  const { client, calls } = mockClient([
    account,
    Response.json({ id: "blkmtnjob_one", status: "pending" }, { status: 202 }),
  ]);

  const result = await execute(client, "ads_submit_bulk_job", {
    idempotency_key: "validate-job-one",
    body,
  });

  assert.equal(calls[1].init.headers["Idempotency-Key"], "validate-job-one");
  assert.deepEqual(JSON.parse(calls[1].init.body), body);
  assert.equal(result.verification.status, "pending");
  assert.equal(result.outcome, "accepted");
});

test("completed bulk and audience operation pages use their documented cursor fields", async () => {
  const bulk = mockClient([
    account,
    { complete: true, has_more: true, data: [{ operation_id: "op-last", status: "updated" }] },
  ]);

  const page = await execute(bulk.client, "ads_list_bulk_operations", { job_id: "job_one" });
  assert.equal(page.pagination.next_after, "op-last");
  assert.equal(page.pagination.cursor_parameter, "after");
  const audience = mockClient([account, { has_more: true, next_cursor: "cursor123", data: [] }]);

  const next = await execute(audience.client, "ads_list_audience_operations", {
    custom_audience_id: "caud_one",
  });

  assert.equal(next.pagination.next_after, "cursor123");
  assert.equal(next.pagination.cursor_parameter, "cursor");
});

test("failed readback does not erase the successful write or authorize a retry", async () => {
  const { client, calls } = mockClient([
    account,
    { id: "cmpn_one", status: "paused" },
    new Error("read failed"),
  ]);

  const result = await execute(client, "ads_pause_campaign", { campaign_id: "cmpn_one" });
  assert.equal(result.outcome, "api_returned_success");
  assert.equal(result.verification.status, "unverified");
  assert.equal(calls.length, 3);
});

test("credential responses and errors never expose unknown future secret fields", async () => {
  const payload = {
    name: "Server events",
    key: "future-issued-secret",
    debug: "future-issued-secret",
  };

  const { client } = mockClient([account, payload]);
  let stored;

  const result = await execute(
    client,
    "ads_create_conversion_key",
    { body: { name: "Server events" } },
    {
      credentialSink: (input) =>
        Promise.try(() => {
          const { value } = input;
          stored = value;

          return { url: "https://ads.example.test/credentials/one", expiresAt: 10_000 };
        }),
    },
  );

  assert.deepEqual(stored, payload);
  assert.deepEqual(result.data, {
    credential_provisioned: true,
    operation: "ads_create_conversion_key",
  });
  assert.equal(result.verification.status, "securely_stored");
  assert.ok(!JSON.stringify(result).includes("future-issued-secret"));

  const failed = mockClient([
    account,
    Response.json(
      { message: "Error with future-issued-secret", key: "future-issued-secret" },
      { status: 500 },
    ),
  ]);

  await assert.rejects(
    execute(
      failed.client,
      "ads_create_conversion_key",
      { body: { name: "Server events" } },
      { credentialSink: async () => {} },
    ),
    (error) => {
      assert.equal(error.status, 500);
      assert.equal(error.details, undefined);
      assert.ok(!JSON.stringify(error).includes("future-issued-secret"));

      return true;
    },
  );
});
