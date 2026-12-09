import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { AUTH_TTL, tokenDigest } from "../src/store.mjs";
import { withTransaction } from "../src/storage/postgres.mjs";
import { assertQueryField, queryRows } from "./helpers/database.mjs";
import { authorizationContext, connect, fixture, principal } from "./helpers/store-fixture.mjs";

const { resource, redirectUri, verifier, authorization } = authorizationContext;

test("encrypted grants, flows and handoffs survive restart; no raw keys or tokens reach persisted rows", async (t) => {
  const f = await fixture(t);
  const { code, tokens } = await connect(f.store);
  assert.equal(tokens.token_type, "Bearer");
  assert.equal(tokens.expires_in, 900);
  const first = await principal(f.store, tokens);

  const flow = await f.store.createFlow({
    step: "consent",
    apiKey: "pending-key-secret",
    csrf: "csrf-secret",
  });

  const handoff = await f.store.createSecretHandoff({
    grantId: first.grantId,
    operation: "create_capi_key",
    value: { key: "issued-secret" },
  });

  await f.store.bindBrowserSession("browser-session-secret", first.grantId);
  await f.restart();
  assert.deepEqual(await principal(f.store, tokens), first);
  const { apiKey: pendingKey } = await f.store.getFlow(flow.id);
  assert.deepEqual(
    [pendingKey, await f.store.getSecretHandoff(handoff.id)],
    [
      "pending-key-secret",
      {
        ...handoff,
        grantId: first.grantId,
        operation: "create_capi_key",
      },
    ],
  );

  const tables = [
    "ads_grants",
    "ads_codes",
    "ads_tokens",
    "ads_flows",
    "ads_handoffs",
    "ads_browser_sessions",
    "ads_meta",
  ];

  const persisted = await Promise.all(
    tables.map((table) => queryRows(f, `SELECT * FROM ${table}`)),
  );

  const dump = JSON.stringify(persisted);

  for (const secret of [
    authorization.apiKey,
    code,
    tokens.access_token,
    tokens.refresh_token,
    "pending-key-secret",
    "csrf-secret",
    "issued-secret",
    "browser-session-secret",
  ]) {
    assert.equal(dump.includes(secret), false, "secret absent from persisted SQL rows");
  }

  assert.ok(dump.includes(tokenDigest(tokens.access_token)));
  assert.equal(
    await f.store.authenticate({
      token: tokens.access_token,
      resource: "https://other.example/mcp",
    }),
    null,
  );
  assert.deepEqual(await f.store.consumeSecretHandoff(handoff.id, first.grantId), {
    key: "issued-secret",
  });
});

test("codes enforce PKCE, client, redirect and resource; proven reuse revokes the grant", async (t) => {
  const { store } = await fixture(t);
  const code = await store.createAuthorizationCode({ ...authorization, scopes: ["ads:read"] });
  const input = { code, clientId: "chatgpt", redirectUri, resource, codeVerifier: verifier };

  const invalidInputs = [
    { codeVerifier: "b".repeat(64) },
    { codeVerifier: "short" },
    { clientId: "other" },
    { redirectUri: "https://evil.example" },
    { resource: "https://other.example/mcp" },
  ];

  const rejected = await Promise.all(
    invalidInputs.map((patch) => store.exchangeCode({ ...input, ...patch })),
  );

  assert.deepEqual(
    rejected,
    invalidInputs.map(() => null),
  );

  const tokens = await store.exchangeCode(input);
  assert.ok(tokens.access_token);
  assert.equal(tokens.refresh_token, undefined);
  assert.equal(await store.exchangeCode(input), null);
  assert.equal(await principal(store, tokens), null);
});

test("authorization codes expire before unused grants can issue tokens", async (t) => {
  const f = await fixture(t);
  const code = await f.store.createAuthorizationCode(authorization);
  f.advance(AUTH_TTL.code + 1);
  assert.equal(
    await f.store.exchangeCode({
      code,
      clientId: "chatgpt",
      redirectUri,
      resource,
      codeVerifier: verifier,
    }),
    null,
  );
  await assertQueryField(f, "SELECT count(*) FROM ads_tokens", "count", "0");
});

test("refresh rotation binds client/resource/scopes and replay revokes the entire grant", async (t) => {
  const { store } = await fixture(t);
  const { tokens } = await connect(store);
  const input = { refreshToken: tokens.refresh_token, clientId: "chatgpt", resource };
  assert.equal(await store.refresh({ ...input, clientId: "other" }), null);
  assert.equal(await store.refresh({ ...input, resource: "https://evil.example/mcp" }), null);
  assert.equal(await store.refresh({ ...input, scopes: ["admin"] }), null);
  const second = await store.refresh({ ...input, scopes: ["ads:read", "offline_access"] });
  assert.equal(second.scope, "ads:read offline_access");
  assert.notEqual(second.refresh_token, tokens.refresh_token);
  assert.equal(
    await store.refresh({ ...input, refreshToken: second.refresh_token, scopes: ["ads:write"] }),
    null,
  );
  assert.equal(await store.refresh(input), null);
  assert.equal(await principal(store, second), null);
  assert.equal(await principal(store, tokens), null);
});

test("grants are isolated and revocation erases only the matching credential and browser access", async (t) => {
  const f = await fixture(t);
  const one = await connect(f.store);

  const two = await connect(f.store, {
    account: { id: "adacct_two" },
    apiKey: "ads-test-secret-account-two",
  });

  const first = await principal(f.store, one.tokens);
  const second = await principal(f.store, two.tokens);
  assert.equal(await f.store.bindBrowserSession("browser-session", first.grantId), true);
  assert.deepEqual(
    [
      await f.store.hasBrowserGrant("browser-session", first.grantId),
      await f.store.hasBrowserGrant("browser-session", second.grantId),
    ],
    [true, false],
  );
  assert.equal(await f.store.matchesGrantKey(first.grantId, authorization.apiKey), true);
  assert.equal(await f.store.matchesGrantKey(first.grantId, "ads-test-secret-account-two"), false);
  await f.store.revoke({ token: one.tokens.refresh_token, clientId: "other" });
  assert.ok(await principal(f.store, one.tokens));
  await f.store.revoke({ token: one.tokens.refresh_token, clientId: "chatgpt" });
  assert.equal(await f.store.hasBrowserGrant("browser-session", first.grantId), false);
  assert.equal(await f.store.matchesGrantKey(first.grantId, authorization.apiKey), false);
  assert.equal(await principal(f.store, one.tokens), null);
  const { accountId } = await principal(f.store, two.tokens);
  assert.equal(accountId, "adacct_two");

  const {
    rows: [row],
  } = await f.query(
    "SELECT credential, credential_fingerprint, revoked_at FROM ads_grants WHERE id = $1",
    [first.grantId],
  );

  assert.deepEqual([row.credential, row.credential_fingerprint], [null, null]);
  assert.ok(row.revoked_at);
});

test("expired access tokens, browser sessions and encrypted flows cannot be used", async (t) => {
  const f = await fixture(t);
  const { tokens } = await connect(f.store);
  const first = await principal(f.store, tokens);
  await f.store.bindBrowserSession("browser", first.grantId);
  const flow = await f.store.createFlow({ step: "key", secret: "pending-key" });
  f.advance(AUTH_TTL.access + 1);
  assert.equal(await principal(f.store, tokens), null);
  assert.equal(await f.store.getFlow(flow.id), null);
  assert.ok(
    await f.store.refresh({ refreshToken: tokens.refresh_token, clientId: "chatgpt", resource }),
  );
  f.advance(AUTH_TTL.grant + 1);
  assert.equal(await f.store.hasBrowserGrant("browser", first.grantId), false);
  assert.equal(await f.store.matchesGrantKey(first.grantId, authorization.apiKey), false);
  await f.store.prune();
});

test("flow revision updates and consumption remain single-use across independent pools", async (t) => {
  const f = await fixture(t);
  const stores = [f.store, await f.openStore(), await f.openStore()];
  const flow = await f.store.createFlow({ step: "key", csrf: "sensitive-csrf" });

  const updates = await Promise.all(
    stores.map((store, index) =>
      store.updateFlow(flow.id, flow.revision, { step: "consent", index }),
    ),
  );

  assert.equal(updates.filter(Boolean).length, 1);
  assert.equal(await f.store.consumeFlow(flow.id, flow.revision), null);
  const consumed = await Promise.all(stores.map((store) => store.consumeFlow(flow.id, 1)));
  assert.equal(consumed.filter(Boolean).length, 1);
  assert.equal(consumed.find(Boolean).step, "consent");
  assert.equal(await f.store.getFlow(flow.id), null);
});

test("credential handoffs are grant-bound, expiring and consumed once across independent pools", async (t) => {
  const f = await fixture(t);
  const other = await f.openStore();
  const { tokens: firstTokens } = await connect(f.store);
  const first = await principal(f.store, firstTokens);
  const { tokens: secondTokens } = await connect(other, { account: { id: "adacct_two" } });
  const second = await principal(other, secondTokens);

  const handoff = await f.store.createSecretHandoff({
    grantId: first.grantId,
    operation: "create_capi_key",
    value: { key: "new-secret-value" },
  });

  assert.equal(
    JSON.stringify(await other.getSecretHandoff(handoff.id)).includes("new-secret-value"),
    false,
  );
  assert.equal(await other.consumeSecretHandoff(handoff.id, second.grantId), null);

  const results = await Promise.all([
    f.store.consumeSecretHandoff(handoff.id, first.grantId),
    other.consumeSecretHandoff(handoff.id, first.grantId),
  ]);

  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(results.find(Boolean), { key: "new-secret-value" });

  const expired = await f.store.createSecretHandoff({
    grantId: first.grantId,
    operation: "sftp_password",
    value: "password",
    ttlMs: 1000,
  });

  f.advance(1001);
  assert.equal(await other.getSecretHandoff(expired.id), null);
  assert.equal(await other.consumeSecretHandoff(expired.id, first.grantId), null);
  await assert.rejects(
    () =>
      f.store.createSecretHandoff({
        grantId: first.grantId,
        operation: "x",
        value: "x",
        ttlMs: AUTH_TTL.handoff + 1,
      }),
    /lifetime/u,
  );
});

test("simultaneous authorization-code redemption issues one result then revokes on replay", async (t) => {
  const f = await fixture(t);
  const other = await f.openStore();
  const code = await f.store.createAuthorizationCode(authorization);
  const input = { code, clientId: "chatgpt", redirectUri, resource, codeVerifier: verifier };
  const results = await Promise.all([f.store.exchangeCode(input), other.exchangeCode(input)]);
  assert.equal(results.filter(Boolean).length, 1);
  const winner = results.find(Boolean);
  assert.equal(await principal(f.store, winner), null);
  assert.equal(
    await other.refresh({ refreshToken: winner.refresh_token, clientId: "chatgpt", resource }),
    null,
  );
});

test("simultaneous refresh rotation issues one result and invalidates its family on replay", async (t) => {
  const f = await fixture(t);
  const other = await f.openStore();
  const { tokens } = await connect(f.store);
  const input = { refreshToken: tokens.refresh_token, clientId: "chatgpt", resource };
  const results = await Promise.all([f.store.refresh(input), other.refresh(input)]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await principal(f.store, results.find(Boolean)), null);
  assert.equal(await principal(other, tokens), null);
});

test("revocation racing refresh, browser rebinding and handoff creation cannot resurrect a grant", async (t) => {
  const f = await fixture(t);
  const other = await f.openStore();
  const third = await f.openStore();
  const { tokens } = await connect(f.store, { browserSession: "browser" });
  const first = await principal(f.store, tokens);

  const results = await Promise.allSettled([
    f.store.revoke({ token: tokens.access_token, clientId: "chatgpt" }),
    other.refresh({ refreshToken: tokens.refresh_token, clientId: "chatgpt", resource }),
    third.bindBrowserByKey("browser-again", authorization.apiKey),
    other.createSecretHandoff({
      grantId: first.grantId,
      operation: "create_capi_key",
      value: { key: "secret" },
    }),
  ]);

  for (const [index, result] of results.entries()) {
    if (result.status === "rejected") {
      assert.equal(index, 3);
      assert.match(result.reason.message, /no longer available/u);
    }
  }

  assert.equal(await principal(third, tokens), null);

  if (results[1].status === "fulfilled" && results[1].value) {
    assert.equal(await principal(other, results[1].value), null);
  }

  assert.deepEqual(await third.listBrowserGrants("browser"), []);
  assert.deepEqual(await third.listBrowserGrants("browser-again"), []);
  await assertQueryField(f, "SELECT count(*) FROM ads_handoffs", "count", "0");
  assert.equal(await f.store.bindBrowserSession("late", first.grantId), false);
});

test("atomic rate counters share the exact budget across pools and process restarts", async (t) => {
  const f = await fixture(t);
  const stores = [f.store, await f.openStore(), await f.openStore()];

  const results = await Promise.all(
    Array.from({ length: 36 }, (_, index) =>
      stores[index % stores.length].allowRate("key-submission", 7, 60_000),
    ),
  );

  assert.equal(results.filter(Boolean).length, 7);
  await assertQueryField(f, "SELECT count FROM ads_rate_limits", "count", 7);
  await f.restart();
  assert.equal(await f.store.allowRate("key-submission", 7, 60_000), false);
  f.advance(60_001);

  const refreshed = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      (index % 2 ? f.store : stores[1]).allowRate("key-submission", 7, 60_000),
    ),
  );

  assert.equal(refreshed.filter(Boolean).length, 7);
});

test("concurrency leases enforce per-grant and global caps across pools with idempotent release", async (t) => {
  const f = await fixture(t);
  const stores = [f.store, await f.openStore(), await f.openStore()];

  const input = {
    scope: "ads-operation",
    ownerId: "grant-one",
    limit: 2,
    globalLimit: 3,
    ttlMs: 150_000,
  };

  const first = await Promise.all(
    Array.from({ length: 12 }, (_, index) => stores[index % 3].acquireLease(input)),
  );

  assert.equal(first.filter(Boolean).length, 2);

  const second = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      stores[index % 3].acquireLease({ ...input, ownerId: "grant-two" }),
    ),
  );

  assert.equal(second.filter(Boolean).length, 1);
  assert.equal(await stores[1].acquireLease({ ...input, ownerId: "grant-three" }), null);
  const { rows: active } = await f.query("SELECT * FROM ads_leases");
  assert.equal(active.length, 3);
  assert.equal(JSON.stringify(active).includes("grant-one"), false);
  const released = first.find(Boolean);
  await stores[1].releaseLease(released);
  await f.store.releaseLease(released);
  assert.ok(await stores[2].acquireLease({ ...input, ownerId: "grant-three" }));
  assert.ok(await stores[1].acquireLease({ ...input, scope: "mcp-request" }));
});

test("prune removes abandoned grants and rechecks code redemption after waiting for a grant lock", async (t) => {
  const f = await fixture(t);
  const abandoned = await f.store.createAuthorizationCode(authorization);
  const code = await f.store.createAuthorizationCode(authorization);
  const input = { code, clientId: "chatgpt", redirectUri, resource, codeVerifier: verifier };

  const {
    rows: [{ expires_at: timestamp }],
  } = await f.query("SELECT expires_at FROM ads_codes WHERE hash = $1", [tokenDigest(code)]);

  const pruner = await f.openStore({ now: () => Number(timestamp) + 1 });
  const pool = await f.openPool();
  const locked = Promise.withResolvers();
  const release = Promise.withResolvers();

  const blocker = withTransaction(pool, async (client) => {
    await client.query("SELECT hash FROM ads_codes WHERE hash = $1 FOR UPDATE", [
      tokenDigest(code),
    ]);
    locked.resolve(client.processID);
    await release.promise;
  });

  const waitForBlocked = async (pid) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { rows } = await f.query(
        "SELECT pid FROM pg_stat_activity WHERE $1::integer = ANY(pg_blocking_pids(pid))",
        [pid],
      );

      if (rows.length) {
        return rows[0].pid;
      }

      await sleep(10);
    }

    assert.fail("Expected an independent transaction to be blocked on the row lock.");
  };

  const blockerPid = await locked.promise;
  const exchange = f.store.exchangeCode(input);
  let prune;

  try {
    const exchangePid = await waitForBlocked(blockerPid);
    prune = pruner.prune();
    await waitForBlocked(exchangePid);
  } finally {
    release.resolve();
    await blocker;
    await prune;
  }

  const tokens = await exchange;
  assert.ok(tokens);
  assert.ok(await principal(f.store, tokens));
  const { rows } = await f.query("SELECT hash, used_at FROM ads_codes");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].hash, tokenDigest(code));
  assert.notEqual(rows[0].hash, tokenDigest(abandoned));
  assert.notEqual(rows[0].used_at, null);
  await assertQueryField(f, "SELECT count(*) FROM ads_grants", "count", "1");
  assert.equal(await f.store.exchangeCode(input), null);
  assert.equal(await principal(f.store, tokens), null);
});
