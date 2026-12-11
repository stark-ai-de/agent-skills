import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { AUTH_TTL, tokenDigest } from "../src/store.mjs";
import { migrateDatabase, readMigrations } from "../src/storage/migrations.mjs";
import {
  createDatabasePool,
  validateDatabaseUrl,
  withTransaction,
} from "../src/storage/postgres.mjs";
import { assertQueryField, createTestStore, databaseTime } from "./helpers/database.mjs";
import { authorizationContext, connect, fixture, principal } from "./helpers/store-fixture.mjs";

const { resource, redirectUri, verifier, authorization } = authorizationContext;

test("abandoned function leases survive a pool restart then expire by the shared TTL", async (t) => {
  const f = await fixture(t);

  const input = {
    scope: "mcp-request",
    ownerId: "grant-one",
    limit: 1,
    globalLimit: 1,
    ttlMs: 150_000,
  };

  const abandoned = await f.store.acquireLease(input);
  assert.ok(abandoned);
  await f.restart();
  assert.equal(await f.store.acquireLease(input), null);
  f.advance(150_001);
  const replacement = await f.store.acquireLease(input);
  assert.ok(replacement);
  assert.notEqual(replacement, abandoned);
  await assertQueryField(f, "SELECT count(*) FROM ads_leases", "count", "1");
});

test("cleanup preserves spent codes/refresh tokens for replay and removes expired state and leases", async (t) => {
  const f = await fixture(t);
  const { input, tokens } = await connect(f.store, { browserSession: "browser" });
  const first = await principal(f.store, tokens);
  await f.store.refresh({ refreshToken: tokens.refresh_token, clientId: "chatgpt", resource });
  await f.store.createFlow({ step: "key", apiKey: "pending" });
  await f.store.createSecretHandoff({ grantId: first.grantId, operation: "key", value: "secret" });
  await f.store.allowRate("attempt", 2, 60_000);
  await f.store.acquireLease({
    scope: "mcp-request",
    ownerId: first.grantId,
    limit: 1,
    globalLimit: 1,
    ttlMs: 1000,
  });
  f.advance(AUTH_TTL.browser + 1);
  await f.store.prune();

  await Promise.all(
    ["ads_flows", "ads_browser_sessions", "ads_handoffs", "ads_rate_limits", "ads_leases"].map(
      (table) => assertQueryField(f, `SELECT count(*) FROM ${table}`, "count", "0"),
    ),
  );

  await assertQueryField(
    f,
    "SELECT count(*) FROM ads_codes WHERE used_at IS NOT NULL",
    "count",
    "1",
  );
  await assertQueryField(f, "SELECT count(*) FROM ads_tokens WHERE kind = 'refresh'", "count", "2");
  await assertQueryField(f, "SELECT count(*) FROM ads_tokens WHERE kind = 'access'", "count", "0");
  assert.equal(await f.store.exchangeCode(input), null);
  await assertQueryField(f, "SELECT credential FROM ads_grants", "credential", null);
  f.advance(AUTH_TTL.grant + 1);
  await f.store.prune();

  await Promise.all(
    ["ads_grants", "ads_codes", "ads_tokens"].map((table) =>
      assertQueryField(f, `SELECT count(*) FROM ${table}`, "count", "0"),
    ),
  );
});

test("database constraint failures roll back code consumption and token issuance together", async (t) => {
  const f = await fixture(t);
  const code = await f.store.createAuthorizationCode(authorization);
  const input = { code, clientId: "chatgpt", redirectUri, resource, codeVerifier: verifier };
  await f.query("ALTER TABLE ads_tokens ADD CONSTRAINT deny_issuance CHECK (false) NOT VALID");
  await assert.rejects(() => f.store.exchangeCode(input));

  const {
    rows: [{ used_at: usedAt }],
  } = await f.query("SELECT used_at FROM ads_codes WHERE hash = $1", [tokenDigest(code)]);

  assert.equal(usedAt, null);
  await assertQueryField(f, "SELECT count(*) FROM ads_tokens", "count", "0");
  await f.query("ALTER TABLE ads_tokens DROP CONSTRAINT deny_issuance");
  const { access_token: accessToken } = await f.store.exchangeCode(input);
  assert.ok(accessToken);
});

test("the key sentinel rejects wrong keys and ciphertext cannot be transplanted between grants", async (t) => {
  const f = await fixture(t);
  const one = await connect(f.store);
  const two = await connect(f.store, { account: { id: "adacct_two" }, apiKey: "another-secret" });
  const first = await principal(f.store, one.tokens);
  const second = await principal(f.store, two.tokens);

  const {
    rows: [{ value: before }],
  } = await f.query("SELECT value FROM ads_meta WHERE name = 'key-check'");

  await assert.rejects(
    () => f.openStore({ encryptionKey: randomBytes(32) }),
    /cannot open this credential database/u,
  );
  await assertQueryField(f, "SELECT value FROM ads_meta WHERE name = 'key-check'", "value", before);
  await f.query(
    "UPDATE ads_grants SET credential = (SELECT credential FROM ads_grants WHERE id = $1) WHERE id = $2",
    [first.grantId, second.grantId],
  );
  await assert.rejects(() => principal(f.store, two.tokens));
  const { apiKey } = await principal(f.store, one.tokens);
  assert.equal(apiKey, authorization.apiKey);
});

test("runtime refuses an unmigrated database without creating any tables", async (t) => {
  const f = await fixture(t, { initialize: false });
  await assert.rejects(() => f.openStore(), /needs explicit migration/u);
  await assertQueryField(
    f,
    {
      text: "SELECT count(*) FROM information_schema.tables WHERE table_schema = $1",
      values: [f.schema],
    },
    "count",
    "0",
  );
});

test("concurrent explicit migrations serialize; concurrent different keys cannot replace the sentinel", async (t) => {
  const f = await fixture(t, { initialize: false });
  const input = { databaseUrl: f.databaseUrl, deploymentEnvironment: "test" };
  const migrations = await Promise.all([migrateDatabase(input), migrateDatabase(input)]);
  assert.deepEqual(migrations.map((r) => r.applied.length).toSorted(), [0, 1]);

  const opened = await Promise.allSettled([
    f.openStore({ encryptionKey: randomBytes(32) }),
    f.openStore({ encryptionKey: randomBytes(32) }),
  ]);

  assert.equal(opened.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    opened.find((r) => r.status === "rejected").reason.message,
    /cannot open this credential database/u,
  );
  await assertQueryField(f, "SELECT count(*) FROM ads_meta WHERE name = 'key-check'", "count", "1");
});

test("migration failures roll back all schema changes and allow a clean retry", async (t) => {
  const f = await fixture(t, { initialize: false });
  await f.query("CREATE TABLE ads_tokens (unexpected TEXT)");
  await assert.rejects(() =>
    migrateDatabase({ databaseUrl: f.databaseUrl, deploymentEnvironment: "test" }),
  );

  const { rows: after } = await f.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name",
    [f.schema],
  );

  assert.deepEqual(
    after.map((r) => r.table_name),
    ["ads_tokens"],
  );
  await f.query("DROP TABLE ads_tokens");

  const { applied } = await migrateDatabase({
    databaseUrl: f.databaseUrl,
    deploymentEnvironment: "test",
  });

  assert.deepEqual(applied, ["001"]);
});

test("checksum drift, future schemas and deployment-environment mismatch fail closed", async (t) => {
  const f = await fixture(t);
  const input = { databaseUrl: f.databaseUrl, deploymentEnvironment: "test" };
  await assert.rejects(
    () => f.openStore({ deploymentEnvironment: "production" }),
    /deployment environment does not match/u,
  );
  await assert.rejects(
    () => migrateDatabase({ ...input, deploymentEnvironment: "preview" }),
    /deployment environment does not match/u,
  );
  await assertQueryField(
    f,
    "SELECT value FROM ads_meta WHERE name = 'deployment-environment'",
    "value",
    "test",
  );
  await f.query("UPDATE ads_schema_migrations SET checksum = 'changed'");
  await assert.rejects(() => f.openStore(), /checksum does not match/u);
  await assert.rejects(() => migrateDatabase(input), /checksum does not match/u);
  const [{ checksum }] = await readMigrations();
  await f.query("UPDATE ads_schema_migrations SET checksum = $1", [checksum]);
  await f.query("INSERT INTO ads_schema_migrations (version, checksum) VALUES ('999', 'future')");
  await assert.rejects(() => f.openStore(), /unsupported newer schema/u);
  await assert.rejects(() => migrateDatabase(input), /unsupported newer schema/u);
});

test("an injected pool remains caller-owned while store close is idempotent and terminal", async (t) => {
  const f = await fixture(t);
  const pool = await f.openPool();
  const injected = await f.openStore({ pool });
  await injected.close();
  await injected.close();
  await assertQueryField(pool, "SELECT 1 AS alive", "alive", 1);
  await assert.rejects(() => injected.getFlow("none"), /store is closed/u);
});

test("the production clock comes from PostgreSQL and remote pools require verified TLS", async (t) => {
  const f = await createTestStore(t);

  const before = await databaseTime(f);

  const flow = await f.store.createFlow({ step: "key" });

  const after = await databaseTime(f);

  assert.ok(flow.expiresAt >= before + AUTH_TTL.flow);
  assert.ok(flow.expiresAt <= after + AUTH_TTL.flow);
  assert.throws(
    () => createDatabasePool({ databaseUrl: "postgresql://db.example/test?sslmode=require" }),
    /sslmode=verify-full/u,
  );

  for (const suffix of [
    "sslmode=verify-full&sslmode=disable",
    "host=remote.example&sslmode=disable",
    "sslmode=disable&query_timeout=0",
    "sslmode=disable&options=-c%20statement_timeout%3D0",
  ]) {
    assert.throws(
      () => validateDatabaseUrl(`postgresql://localhost/ads_test?${suffix}`),
      /unsupported or duplicate|simple search_path/u,
    );
  }

  assert.equal(
    validateDatabaseUrl("postgresql://db.example/ads?sslmode=verify-full"),
    "postgresql://db.example/ads?sslmode=verify-full",
  );
});

test("server query limits are transaction-local and reset on pooled connection reuse", async (t) => {
  const f = await fixture(t);
  const pool = await f.openPool();

  const settings =
    "SELECT current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock, current_setting('idle_in_transaction_session_timeout') AS idle";

  const {
    rows: [before],
  } = await pool.query(settings);

  const inside = await withTransaction(pool, async (client) => {
    const {
      rows: [row],
    } = await client.query(settings);

    return row;
  });

  assert.deepEqual(inside, { statement: "10s", lock: "5s", idle: "15s" });

  const {
    rows: [after],
  } = await pool.query(settings);

  assert.deepEqual(after, before);
});

test("migration CLI prefers DATABASE_URL_UNPOOLED and falls back to DATABASE_URL", async (t) => {
  const direct = await fixture(t, { initialize: false });
  const fallback = await fixture(t, { initialize: false });
  const script = fileURLToPath(new URL("../scripts/migrate.mjs", import.meta.url));
  const run = promisify(execFile);
  const env = { ...process.env, ADS_DEPLOYMENT_ENVIRONMENT: "test", VERCEL_ENV: "" };

  const first = await run(process.execPath, [script], {
    env: { ...env, DATABASE_URL: fallback.databaseUrl, DATABASE_URL_UNPOOLED: direct.databaseUrl },
    timeout: 20_000,
  });

  assert.deepEqual(JSON.parse(first.stdout).applied, ["001"]);
  await assertQueryField(
    fallback,
    "SELECT to_regclass('ads_schema_migrations') AS ledger",
    "ledger",
    null,
  );

  const second = await run(process.execPath, [script], {
    env: { ...env, DATABASE_URL: fallback.databaseUrl, DATABASE_URL_UNPOOLED: "" },
    timeout: 20_000,
  });

  assert.deepEqual(JSON.parse(second.stdout).applied, ["001"]);
  await assertQueryField(
    fallback,
    "SELECT value FROM ads_meta WHERE name = 'deployment-environment'",
    "value",
    "test",
  );
});
