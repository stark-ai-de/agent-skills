import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { AdsClientError, sanitize } from "../src/ads-client.mjs";
import { OPERATION_BY_NAME } from "../src/operations.mjs";

import { account, key, mockClient, execute } from "./helpers/ads-client.mjs";

test("credential URL redaction preserves schemes/users and covers multiple or relative URLs", () => {
  assert.equal(
    sanitize(
      "SFTP://user:first-secret@files.example/path https://other:second:secret@web.example/?a=1 //:empty-user-secret@relative.example",
    ),
    "SFTP://user:[REDACTED]@files.example/path https://other:[REDACTED]@web.example/?a=1 //:[REDACTED]@relative.example",
  );
  assert.equal(
    sanitize("custom+scheme://user:percent%2Fencoded@host"),
    "custom+scheme://user:[REDACTED]@host",
  );

  for (const plain of [
    "https://host.example/path:value@example",
    "https://host.example/path",
    "//name:value without an at-sign",
  ]) {
    assert.equal(sanitize(plain), plain);
  }
});

test("sanitizer redacts known secrets in property names and camelCase credential fields", () => {
  const value = {
    [`echo-${key}`]: "detail",
    accessToken: "access-secret",
    nested: [{ apiKey: "api-secret", sftpPassword: "sftp-secret", status: "ready" }],
    clientSecret: "client-secret",
  };

  const result = sanitize(value, [key]);
  assert.deepEqual(result, {
    "echo-[REDACTED]": "detail",
    accessToken: "[REDACTED]",
    nested: [{ apiKey: "[REDACTED]", sftpPassword: "[REDACTED]", status: "ready" }],
    clientSecret: "[REDACTED]",
  });
});

test("large sanitizer inputs finish within an externally enforced CPU regression budget", () => {
  const source = new URL("../src/ads-client.mjs", import.meta.url).href;

  const script = `
    import assert from 'node:assert/strict';
    import { sanitize } from ${JSON.stringify(source)};
    const plain = 'x'.repeat(1024 * 1024);
    assert.equal(sanitize(plain), plain);
    assert.equal(sanitize('//' + plain), '//' + plain);
    assert.equal(sanitize('sftp://user:' + plain + '@host'), 'sftp://user:[REDACTED]@host');
    assert.equal(sanitize('/'.repeat(1024 * 1024)), '/'.repeat(1024 * 1024));
  `;
  // A node:test timer cannot interrupt a synchronous regex loop. The parent
  // process must kill a regressed child instead of hanging the whole test suite.

  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    timeout: 5000,
    encoding: "utf-8",
    maxBuffer: 4096,
  });

  assert.equal(result.error, undefined, "Sanitizer subprocess exceeded its external time budget.");
  assert.equal(result.status, 0, result.stderr);
});

test("report serializes canonical fields, inclusive range, attribution and account timezone", async () => {
  const { client, calls } = mockClient([
    account,
    { data: [{ id: "one", campaign_spend: 12.34 }], has_more: true, last_id: "one" },
  ]);

  const result = await execute(client, "ads_get_account_insights", {
    query: {
      fields: ["campaign.id", "campaign.clicks", "campaign.spend"],
      time_ranges: [{ type: "date_range", since: "2026-11-16", until: "2026-11-22" }],
      attribution_window_days: 7,
      view_through_attribution_window_days: 0,
      attribution_time_basis: "conversion_time",
    },
  });

  assert.deepEqual(calls[1].url.searchParams.getAll("fields[]"), [
    "campaign.id",
    "campaign.clicks",
    "campaign.spend",
  ]);
  assert.deepEqual(JSON.parse(calls[1].url.searchParams.get("time_ranges[]")), {
    type: "date_range",
    since: "2026-11-16",
    until: "2026-11-22",
    timezone: "Europe/Berlin",
  });
  assert.equal(calls[1].url.searchParams.get("view_through_attribution_window_days"), "0");
  assert.equal(calls[1].init.headers.Authorization, `Bearer ${key}`);
  assert.equal(calls[1].init.redirect, "error");
  assert.equal(result.pagination.next_after, "one");
  assert.equal(result.pagination.cursor_parameter, "after");
  assert.equal(Object.hasOwn(result.pagination, "next_before"), false);
  assert.equal(result.pagination.complete, false);
  assert.equal(result.data.data[0].campaign_spend, 12.34);
});

test("account mismatch blocks resource calls and user input cannot switch account", async () => {
  const { client, calls } = mockClient([{ ...account, id: "adacct_other" }]);
  await assert.rejects(
    execute(client, "ads_pause_campaign", { campaign_id: "cmpn_one" }),
    (error) => error.code === "account_mismatch",
  );
  assert.equal(calls.length, 1);
  const second = mockClient([]);
  await assert.rejects(
    second.client.execute(OPERATION_BY_NAME.get("ads_list_campaigns"), {
      expected_account_id: "adacct_other",
    }),
    (error) => error.code === "account_mismatch",
  );
  assert.equal(second.calls.length, 0);
});

test("campaign platform changes preserve existing location/audience siblings and verify readback", async () => {
  const before = {
    id: "cmpn_one",
    targeting: {
      locations: { countries: ["US"] },
      custom_audiences: { ids: ["caud_one"] },
      platforms: { included: ["web"] },
    },
  };

  const after = {
    ...before,
    targeting: { ...before.targeting, platforms: { included: ["desktop_web"] } },
  };

  const { client, calls } = mockClient([account, before, after, after]);

  const result = await execute(client, "ads_update_campaign", {
    campaign_id: "cmpn_one",
    body: { targeting: { platforms: { included: ["desktop_web"] } } },
  });

  assert.deepEqual(JSON.parse(calls[2].init.body).targeting, after.targeting);
  assert.equal(result.verification.status, "read_back");
});

test("campaign writes require matching identity and requested budget and lifecycle state", async () => {
  const input = {
    campaign_id: "cmpn_one",
    body: { budget: { daily_spend_limit_micros: 1_000_000 } },
  };

  const expected = { id: input.campaign_id, ...input.body };
  await Promise.all(
    [
      {},
      { ...expected, id: "cmpn_other" },
      { ...expected, budget: { daily_spend_limit_micros: 500_000 } },
    ].map(async (resource) => {
      const { client } = mockClient([account, expected, resource]);
      const result = await execute(client, "ads_update_campaign", input);
      assert.equal(result.outcome, "api_returned_success");
      assert.equal(result.verification.status, "unverified");
    }),
  );
  await Promise.all(
    ["active", "paused"].map(async (status) => {
      const { client } = mockClient([account, { id: expected.id }, { id: expected.id, status }]);
      const result = await execute(client, "ads_pause_campaign", { campaign_id: expected.id });
      assert.equal(result.verification.status, status === "paused" ? "read_back" : "unverified");
    }),
  );
});

test("targeting replacement verifies that omitted rules were cleared", async () => {
  const stale = { id: "cmpn_one", targeting: { platforms: { included: ["web"] } } };
  const { client, calls } = mockClient([account, stale, stale]);

  const result = await execute(client, "ads_update_campaign", {
    campaign_id: stale.id,
    replace_targeting: true,
    body: { targeting: {} },
  });

  assert.deepEqual(JSON.parse(calls[1].init.body), { targeting: {} });
  assert.equal(result.verification.status, "unverified");
});

test("feed settings readback requires the feed ID and requested settings", async () => {
  const input = { feed_id: "feed_one", body: { is_full_refresh: true } };
  const expected = { feed_id: input.feed_id, ...input.body };
  await Promise.all(
    [
      [expected, "read_back"],
      [{ ...expected, feed_id: "feed_other" }, "unverified"],
      [{ feed_id: expected.feed_id }, "unverified"],
    ].map(async ([resource, status]) => {
      const { client } = mockClient([account, expected, resource]);
      const result = await execute(client, "ads_update_feed_settings", input);
      assert.equal(result.verification.status, status);
    }),
  );
});

test("timeout during a write is uncertain and is never automatically retried", async () => {
  const { client, calls } = mockClient([account, new Error(`network ${key}`)]);
  await assert.rejects(
    execute(client, "ads_pause_campaign", { campaign_id: "cmpn_one" }),
    (error) => {
      assert.equal(error.uncertain, true);
      assert.equal(error.code, "transport_error");
      assert.ok(!JSON.stringify(error).includes(key));

      return true;
    },
  );
  assert.equal(calls.length, 2);
});

test("API errors preserve status and useful code while redacting credentials", async () => {
  const { client } = mockClient([
    account,
    Response.json(
      {
        error: {
          code: "feed_not_enabled",
          message: `No access for ${key}`,
          api_key: "another-secret",
        },
      },
      { status: 403 },
    ),
  ]);

  await assert.rejects(execute(client, "ads_list_feeds", {}), (error) => {
    assert.ok(error instanceof AdsClientError);
    assert.equal(error.status, 403);
    assert.equal(error.details.error.code, "feed_not_enabled");
    assert.ok(!JSON.stringify(error).includes(key));
    assert.ok(!JSON.stringify(error).includes("another-secret"));

    return true;
  });
});

test("credential provisioning requires destination before any API call and never returns the secret", async () => {
  const first = mockClient([]);
  await assert.rejects(
    execute(first.client, "ads_create_conversion_key", { body: { name: "Server events" } }),
    (error) => error.code === "credential_destination_required",
  );
  assert.equal(first.calls.length, 0);
  const { client } = mockClient([account, { name: "Server events", api_key: "issued-secret" }]);
  let delivered;

  const result = await execute(
    client,
    "ads_create_conversion_key",
    { body: { name: "Server events" } },
    {
      credentialSink: async (value) => {
        delivered = value;

        return { url: "https://ads.example.test/credentials/handoff", expiresAt: 12_345 };
      },
    },
  );

  assert.equal(delivered.value.api_key, "issued-secret");
  assert.equal(result.credential.url, "https://ads.example.test/credentials/handoff");
  assert.ok(!JSON.stringify(result).includes("issued-secret"));
});

test("bulk incomplete results never manufacture a pagination cursor", async () => {
  const { client } = mockClient([
    account,
    {
      complete: false,
      has_more: true,
      data: [{ operation_id: "op-one", status: "failed", error: "temporary" }],
    },
  ]);

  const result = await execute(client, "ads_list_bulk_operations", { job_id: "blkmtnjob_one" });
  assert.equal(result.pagination.complete, false);
  assert.equal(result.pagination.next_after, null);
  assert.equal(result.data.data[0].status, "failed");
});
