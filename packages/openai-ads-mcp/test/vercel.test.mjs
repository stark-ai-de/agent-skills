import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { getTransformedRoutes } from "@vercel/routing-utils";
import { z } from "zod";
import { createVercelHandler } from "../src/vercel.mjs";
import { createDatabasePool } from "../src/storage/postgres.mjs";
import { createTestStore } from "./helpers/database.mjs";
import {
  streamingApplication,
  assertCronRejections,
  credentialHandoff,
} from "./helpers/vercel.mjs";

const throughVercelRewrites = function throughVercelRewrites(url, options) {
  const manifest = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf-8"));
  const source = new URL(url);
  const { routes, error } = getTransformedRoutes({ rewrites: manifest.rewrites });
  assert.equal(error, null);

  const route = routes.find(
    (entry) =>
      z.string().safeParse(entry.src).success && new RegExp(entry.src, "u").test(source.pathname),
  );

  assert.ok(route, `No Vercel rewrite matches ${source.pathname}`);

  const destination = new URL(
    source.pathname.replace(new RegExp(route.src, "u"), route.dest),
    source.origin,
  );

  assert.equal(destination.pathname, "/api/index");
  // Vercel preserves the original pathname and merges the compiled rewrite's
  // query into the function URL. Unused named captures therefore reach guards.

  for (const [name, value] of destination.searchParams) {
    source.searchParams.set(name, value);
  }

  return new Request(source, options);
};

const origin = "https://ads.example.test";

const config = {
  publicOrigin: origin,
  isVercel: true,
  allowedOrigins: [origin, "https://chatgpt.com"],
  oauthClients: [
    {
      clientId: "test-client",
      redirectUris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
    },
  ],
  deploymentEnvironment: "development",
  cronSecret: "synthetic-cron-secret-".repeat(3),
};

const sendConcurrentRequests = (runtime) =>
  Promise.all(
    Array.from({ length: 8 }, () =>
      runtime.fetch(
        new Request(`${origin}/mcp`, {
          headers: {
            host: "ads.example.test",
            "x-ads-client-address": "attacker",
            "x-forwarded-for": "attacker",
            "x-forwarded-host": "evil.example",
            "x-forwarded-proto": "http",
            forwarded: "for=attacker;host=evil.example",
            "x-vercel-forwarded-for": "203.0.113.7",
          },
        }),
      ),
    ),
  );

test("the Vercel adapter shares one warm pool and preserves streams, cookies and trusted client IP", async (t) => {
  const lifecycle = { pools: 0, attached: 0, closed: 0, applicationClosed: 0 };
  const observed = [];

  const runtime = createVercelHandler({
    configLoader: () => config,
    poolFactory: () => {
      lifecycle.pools += 1;

      return {
        end: async () => {
          lifecycle.closed += 1;
        },
      };
    },
    attachPool: () => {
      lifecycle.attached += 1;
    },
    applicationFactory: async () =>
      streamingApplication(observed, () => {
        lifecycle.applicationClosed += 1;
      }),
  });

  t.after(() => runtime.close());

  const responses = await sendConcurrentRequests(runtime);

  assert.equal(lifecycle.pools, 1);
  assert.equal(lifecycle.attached, 1);
  assert.equal(lifecycle.closed, 0);
  assert.equal(lifecycle.applicationClosed, 0);

  for (const request of observed) {
    assert.equal(request.url, `${origin}/mcp`);
    assert.equal(request.headers.get("x-ads-client-address"), "203.0.113.7");
    assert.equal(request.headers.get("x-forwarded-for"), null);
    assert.equal(request.headers.get("forwarded"), null);
  }

  await Promise.all(
    responses.map(async (response) => {
      assert.equal(response.headers.getSetCookie().length, 2);

      for (const name of ["cache-control", "cdn-cache-control", "vercel-cdn-cache-control"]) {
        assert.equal(response.headers.get(name), "no-store");
      }

      assert.equal(await response.text(), "data: first\n\ndata: last\n\n");
    }),
  );

  await runtime.close();
  await runtime.close();
  assert.equal(lifecycle.applicationClosed, 1);
  assert.equal(lifecycle.closed, 1);
});

test("Vercel rejects spoofed origins before opening a database and never trusts proxy identity outside Vercel", async (t) => {
  let pools = 0;
  let observed;

  const runtime = createVercelHandler({
    env: { VERCEL_URL: "synthetic-deployment.vercel.app" },
    configLoader: () => ({ ...config, isVercel: false }),
    poolFactory: () => {
      pools += 1;

      return { end: async () => {} };
    },
    attachPool: () => {},
    applicationFactory: async () => ({
      handle: async (request) => {
        observed = request;

        return new Response("ok");
      },
      close: async () => {},
    }),
  });

  t.after(() => runtime.close());

  const invalidRequests = [
    new Request("https://evil.example/mcp", {
      headers: { "x-forwarded-host": "ads.example.test", "x-forwarded-proto": "https" },
    }),
    new Request(`${origin}/mcp`, { headers: { host: "evil.example" } }),
    new Request("https://synthetic-deployment.vercel.app/internal/prune", {
      headers: { authorization: `Bearer ${config.cronSecret}` },
    }),
  ];

  const rejected = await Promise.all(invalidRequests.map((request) => runtime.fetch(request)));

  assert.deepEqual(
    rejected.map(({ status }) => status),
    [400, 400, 400],
  );
  assert.equal(pools, 0);

  const result = await runtime.fetch(
    new Request(`${origin}/mcp`, {
      headers: { "x-ads-client-address": "attacker", "x-vercel-forwarded-for": "203.0.113.7" },
    }),
  );

  assert.equal(result.status, 200);
  assert.equal(observed.headers.get("x-ads-client-address"), "unknown");
  await result.text();
});

const sendDiagnosticRequests = async (runtime) => {
  const response = await runtime.fetch(
    new Request(`${origin}/oauth/token?state=synthetic-sensitive-state`, {
      method: "POST",
      headers: {
        origin: "https://chatgpt.com",
        authorization: "Bearer synthetic-sensitive-bearer",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "code=synthetic-sensitive-code",
    }),
  );

  assert.equal(response.status, 400);
  await response.text();
  const wrongHost = await runtime.fetch(new Request("https://evil.example/oauth/authorize"));
  assert.equal(wrongHost.status, 400);
  await wrongHost.text();
  const health = await runtime.fetch(new Request(`${origin}/health`));
  await health.text();
};

test("OAuth request diagnostics log only bounded routes, statuses and safe categories", async (t) => {
  const events = [];

  const runtime = createVercelHandler({
    configLoader: () => config,
    poolFactory: () => ({ end: async () => {} }),
    attachPool: () => {},
    applicationFactory: async () => ({
      handle: async () =>
        new Response("synthetic-sensitive-response", {
          status: 400,
          headers: {
            "x-ads-oauth-error": "invalid_grant",
            "set-cookie": "synthetic-sensitive-cookie",
          },
        }),
      close: async () => {},
    }),
    oauthLogger: (event) => events.push(event),
  });

  t.after(() => runtime.close());

  await sendDiagnosticRequests(runtime);
  assert.deepEqual(events, [
    {
      event: "ads.oauth.request",
      route: "/oauth/token",
      method: "POST",
      status: 400,
      originClass: "allowed",
      error: "invalid_grant",
    },
    {
      event: "ads.oauth.request",
      route: "/oauth/authorize",
      method: "GET",
      status: 400,
      originClass: "absent",
    },
  ]);
  assert.doesNotMatch(JSON.stringify(events), /synthetic-sensitive|evil\.example/u);
});

test("failed initialization closes its pool, redacts details and retries on a later invocation", async (t) => {
  let attempts = 0;
  let closed = 0;

  const runtime = createVercelHandler({
    configLoader: () => config,
    poolFactory: () => ({
      end: async () => {
        closed += 1;
      },
    }),
    attachPool: () => {},
    applicationFactory: async () => {
      attempts += 1;

      if (attempts === 1) {
        throw new Error("postgresql://user:DO-NOT-LEAK@private-db/ads");
      }

      return { handle: async () => new Response("ready"), close: async () => {} };
    },
  });

  t.after(() => runtime.close());
  const failed = await runtime.fetch(new Request(`${origin}/health`));
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /DO-NOT-LEAK|private-db/u);
  assert.equal(closed, 1);
  const recovered = await runtime.fetch(new Request(`${origin}/health`));

  assert.equal(await recovered.text(), "ready");
  assert.equal(attempts, 2);
});

const assertScheduledCleanup = async (runtime, deploymentHost) => {
  const deploymentOrigin = `https://${deploymentHost}`;
  const cronHeaders = { host: deploymentHost, authorization: `Bearer ${config.cronSecret}` };

  const scheduled = await runtime.fetch(
    new Request(`${deploymentOrigin}/internal/prune`, { headers: cronHeaders }),
  );

  assert.equal(scheduled.status, 200);
  assert.deepEqual(await scheduled.json(), { ok: true });

  const unauthenticatedCron = await runtime.fetch(
    new Request(`${deploymentOrigin}/internal/prune`, { headers: { host: deploymentHost } }),
  );

  assert.equal(unauthenticatedCron.status, 401);
  await unauthenticatedCron.text();

  await assertCronRejections(runtime, deploymentOrigin, cronHeaders);
};

test("the native Vercel entry reaches the real PostgreSQL service and protected cleanup route", async (t) => {
  const encryptionKey = randomBytes(32);

  const database = await createTestStore(t, {
    encryptionKey,
    deploymentEnvironment: "development",
  });

  let pools = 0;
  let attached = 0;
  const deploymentHost = "synthetic-deployment.vercel.app";

  const runtime = createVercelHandler({
    env: { VERCEL_URL: deploymentHost },
    configLoader: () => ({ ...config, databaseUrl: database.databaseUrl, encryptionKey }),
    poolFactory: (options) => {
      pools += 1;

      return createDatabasePool(options);
    },
    attachPool: () => {
      attached += 1;
    },
  });

  t.after(() => runtime.close());

  const request = (path, headers = {}) =>
    new Request(`${origin}${path}`, {
      headers: { "x-vercel-forwarded-for": "203.0.113.7", ...headers },
    });

  const [health, metadata] = await Promise.all([
    runtime.fetch(request("/health")),
    runtime.fetch(request("/.well-known/oauth-protected-resource/mcp")),
  ]);

  const [healthPayload, metadataPayload] = await Promise.all([health.json(), metadata.json()]);

  assert.deepEqual([healthPayload.status, metadataPayload.resource], ["ok", `${origin}/mcp`]);
  assert.equal(pools, 1);
  assert.equal(attached, 1);
  const blocked = await runtime.fetch(request("/internal/prune"));
  assert.equal(blocked.status, 401);
  await blocked.text();

  const pruned = await runtime.fetch(
    request("/internal/prune", { authorization: `Bearer ${config.cronSecret}` }),
  );

  assert.equal(pruned.status, 200);
  assert.deepEqual(await pruned.json(), { ok: true });
  await assertScheduledCleanup(runtime, deploymentHost);
});

const assertOneTimeDownload = async (runtime, database) => {
  const { apiKey, downloadUrl } = await credentialHandoff(database, config);
  const queried = await runtime.fetch(throughVercelRewrites(`${downloadUrl}?caller=value`));
  assert.equal(queried.status, 410);
  await queried.text();

  const page = await runtime.fetch(throughVercelRewrites(downloadUrl));
  const html = await page.text();
  assert.equal(page.status, 200, html);
  assert.match(html, /Download once/u);
  assert.doesNotMatch(html, /synthetic-generated-conversion-key/u);
  const { token: csrf } = html.match(/name="csrf" value="(?<token>[^"]+)"/u).groups;
  const [cookie] = page.headers.getSetCookie()[0].split(";");

  const downloaded = await runtime.fetch(
    throughVercelRewrites(downloadUrl, {
      method: "POST",
      headers: { origin, "content-type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf, api_key: apiKey, action: "download" }),
    }),
  );

  assert.equal(downloaded.status, 200);
  assert.match(downloaded.headers.get("content-disposition"), /^attachment;/u);
  assert.deepEqual(await downloaded.json(), { api_key: "synthetic-generated-conversion-key" });
  const replay = await runtime.fetch(throughVercelRewrites(downloadUrl));
  assert.equal(replay.status, 410);
  await replay.text();
};

test("compiled Vercel rewrites preserve discovery and OAuth queries and permit one-time credential downloads", async (t) => {
  const encryptionKey = randomBytes(32);

  const database = await createTestStore(t, {
    encryptionKey,
    deploymentEnvironment: config.deploymentEnvironment,
  });

  const runtime = createVercelHandler({
    configLoader: () => ({ ...config, databaseUrl: database.databaseUrl, encryptionKey }),
    attachPool: () => {},
  });

  t.after(() => runtime.close());

  for (const path of [
    "/.well-known/oauth-authorization-server",
    "/.well-known/oauth-protected-resource/mcp",
    "/oauth/authorize?state=keep%2Bthis&resource=https%3A%2F%2Fads.example.test%2Fmcp",
    "/oauth/token",
    "/oauth/revoke",
  ]) {
    assert.equal(throughVercelRewrites(`${origin}${path}`).url, `${origin}${path}`);
  }

  await assertOneTimeDownload(runtime, database);
});
