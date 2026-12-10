import assert from "node:assert/strict";
import test from "node:test";
import { promisify } from "node:util";
import { setTimeout as waitForTimeout } from "node:timers/promises";
import { request as nodeRequest } from "node:http";
import { createApplication } from "../src/http.mjs";
import { MCP_RESPONSE_BYTES } from "../src/http-limits.mjs";
import { createNodeServer } from "../src/server.mjs";
import { countLeases, createTestStore } from "./helpers/database.mjs";
import { deferLeaseAcquisition } from "./helpers/integration.mjs";
import { integrationAuthorization } from "./helpers/integration-auth.mjs";

const { origin } = integrationAuthorization;

const deadlinePrincipal = {
  grantId: "synthetic-deadline-grant",
  accountId: "adacct_a",
  apiKey: "synthetic-advertiser-key-a",
  scopes: ["ads:read"],
};

const deadlineAuth = {
  handle: () => Promise.resolve(null),
  authenticate(_request, beforeUnlock) {
    return Promise.try(() => {
      beforeUnlock?.(deadlinePrincipal);

      return deadlinePrincipal;
    });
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

    const { store, resumeAcquire, acquiredPromise, releasedPromise, releaseCount } =
      deferLeaseAcquisition(database);

    let upstream = 0;

    const app = await createApplication({
      config: deadlineConfig,
      store,
      auth: deadlineAuth,
      requestTimeoutMs: 150,
      operationTimeoutMs: 100,
      fetchImpl: () => {
        upstream += 1;

        return Promise.reject(new Error("Must not start after deadline."));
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
      assert.equal(releaseCount(), 1);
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
        handle: (request) =>
          Promise.try(
            () =>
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
      handle: (request) =>
        Promise.try(() => {
          observed = request;

          return new Response("ok", {
            headers: [
              ["set-cookie", "first=1; Path=/"],
              ["set-cookie", "second=2; Path=/"],
            ],
          });
        }),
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

    return await promise;
  };

  const { statusCode } = await send("evil.example");
  assert.equal(statusCode, 400);
  const response = await send("ads.example.test");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.headers["set-cookie"], ["first=1; Path=/", "second=2; Path=/"]);
  assert.equal(observed.headers.get("x-ads-client-address"), "127.0.0.1");
  assert.equal(observed.headers.get("x-forwarded-for"), null);
});
