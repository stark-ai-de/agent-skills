import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { startBudgetFixture } from "./fixtures/redis-rest.mjs";

const source = "synthetic-selected-passage";
const key = "stark-ai-focus:format:synthetic";
let id = 0;

const rpc = (method: string, params = {}) => {
  id += 1;

  return { jsonrpc: "2.0", id, method, params };
};

const selected = { markdown: source };

const tool = (name: string, args: Record<string, unknown> = selected) =>
  rpc("tools/call", { name, arguments: args });

type Rpc = ReturnType<typeof rpc>;

const post = async (server: string, message: Rpc | Rpc[]) => {
  const response = await fetch(new URL("/mcp", server), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      "x-forwarded-for": "192.0.2.10",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10_000),
  });

  return { status: response.status, headers: response.headers, body: await response.json() };
};

const free = async (a: string, b: string) => {
  const init = await post(
    a,
    rpc("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    }),
  );

  assert.equal(init.body.result.protocolVersion, "2025-11-25");
  const listed = await post(a, rpc("tools/list"));
  assert.equal(listed.body.result.tools.length, 2);

  const resource = await post(
    b,
    rpc("resources/read", { uri: "ui://stark-ai-focus/reader/1.0.0.html" }),
  );

  assert.ok(resource.body.result.contents[0].text.includes("<html"));
  const ready = await fetch(new URL("/readyz", b));
  assert.equal(ready.status, 200);
};

const assertOutcome = ({ status, headers, body }: Awaited<ReturnType<typeof post>>) => {
  if (status === 200) {
    assert.equal(body.result.structuredContent.ok, true);

    return;
  }

  const { error } = body.result.structuredContent;
  assert.equal(error.code, "busy");
  assert.equal(body.result.isError, true);
  assert.ok(error.retryAfterMs > 0 && error.retryAfterMs <= 60_000);
  assert.equal(headers.get("retry-after"), String(Math.ceil(error.retryAfterMs / 1000)));
  assert.ok(!JSON.stringify(body).includes(source));
};

type Fixture = Awaited<ReturnType<typeof startBudgetFixture>>;

const checkDiscovery = async (a: string, b: string, store: Fixture) => {
  await free(a, b);
  const unknown = await post(b, tool("unknown_tool"));
  assert.ok(unknown.body.error || unknown.body.result?.isError);
  const invalid = await post(a, tool("format_text", { markdown: 42 }));
  assert.ok(invalid.body.error || invalid.body.result?.isError);
  const misconfigured = await store.startReader({ FOCUS_UI_DOMAIN: "" });
  const unavailable = await post(misconfigured, rpc("tools/list"));
  assert.equal(unavailable.status, 503);
  assert.deepEqual(unavailable.body, { error: "Reader service unavailable." });
  assert.deepEqual(store.commands, []);
  assert.equal(await store.redis("DBSIZE"), 0);
};

const checkSchemaDiagnostic = async (server: string, name: string, nested: boolean) => {
  const marker = "private-field-name";
  const field = { [marker.repeat(40)]: "private-field-value" };
  const args = { ...selected, ...(nested ? { options: field } : field) };
  const { status, body } = await post(server, tool(name, args));
  assert.equal(status, 200);
  assert.equal(body.result.isError, true);
  assert.equal(body.result.structuredContent, undefined);
  const [diagnostic] = body.result.content;
  assert.equal(body.result.content.length, 1);
  assert.equal(diagnostic.type, "text");
  assert.ok(diagnostic.text.length <= 256);

  for (const privateInput of [marker, "private-field-value", source]) {
    assert.ok(!JSON.stringify(body).includes(privateInput));
  }
};

const checkConcurrentCalls = async (a: string, b: string, store: Fixture) => {
  const outcomes = await Promise.all([
    post(a, tool("open_reader")),
    post(b, tool("format_text")),
    post(a, tool("open_reader")),
    post(b, tool("format_text")),
  ]);

  assert.deepEqual(outcomes.map((item) => item.status).toSorted(), [200, 200, 429, 429]);

  for (const outcome of outcomes) {
    assertOutcome(outcome);
  }

  assert.equal(store.commands.length, 4);
  assert.deepEqual(await store.redis("KEYS", "*"), [key]);
  assert.equal(await store.redis("GET", key), "2");
  const ttl = await store.redis("PTTL", key);
  assert.ok(ttl > 0 && ttl <= 60_000);
  await free(a, b);
  assert.equal(store.commands.length, 4);
};

const checkBatches = async (a: string, b: string, store: Fixture) => {
  const ttl = await store.redis("PTTL", key);
  const mixed = await post(a, [rpc("tools/list"), tool("open_reader")]);
  assert.equal(mixed.status, 200);
  assert.equal(mixed.body[0].result.tools.length, 2);
  assert.equal(mixed.body[1].result.structuredContent.error.code, "busy");
  const onlyTools = await post(b, [tool("open_reader"), tool("format_text")]);
  assert.equal(onlyTools.status, 429);
  assert.ok(onlyTools.body.every((item) => item.result.structuredContent.error.code === "busy"));
  assert.equal(store.commands.length, 7);
  assert.equal(await store.redis("GET", key), "2");
  assert.ok((await store.redis("PTTL", key)) <= ttl);

  for (const command of store.commands) {
    assert.equal(command[0], "EVAL");
    assert.deepEqual(command.slice(2), [1, key, 2, 60_000]);
    assert.ok(!JSON.stringify(command).includes(source));
    assert.ok(!JSON.stringify(command).includes("192.0.2.10"));
  }
};

test("two Reader processes share one expiring counter for both tools", async (t) => {
  const store = await startBudgetFixture(t);
  const [a, b] = await Promise.all([store.startReader(), store.startReader()]);
  assert.notEqual(a, b);

  await t.test("discovery and invalid calls leave the store untouched", () =>
    checkDiscovery(a, b, store),
  );

  for (const name of ["format_text", "open_reader"]) {
    for (const nested of [false, true]) {
      await t.test(
        `${name} bounds diagnostics for unknown ${nested ? "option" : "input"} fields`,
        () => checkSchemaDiagnostic(a, name, nested),
      );
    }
  }

  await t.test("simultaneous calls share the global limit", () =>
    checkConcurrentCalls(a, b, store),
  );

  await t.test("batches preserve individual results and store only aggregate counts", () =>
    checkBatches(a, b, store),
  );

  await t.test("expiry opens a new window", async () => {
    // Check real expiry and the next window without adding a short-window mode to the service.
    await store.redis("PEXPIRE", key, 900);
    const nearExpiry = await post(b, tool("format_text"));
    assert.equal(nearExpiry.status, 429);
    assert.equal(nearExpiry.headers.get("retry-after"), "1");
    await delay(nearExpiry.body.result.structuredContent.error.retryAfterMs + 50);
    assert.equal(await store.redis("EXISTS", key), 0);
    const next = await post(a, tool("open_reader"));
    assert.equal(next.status, 200);
    assert.equal(await store.redis("GET", key), "1");
  });

  await t.test("an outage fails closed and recovers without automatic replay", async () => {
    store.setAvailable(false);
    const before = store.commands.length;
    const outage = await post(b, tool("format_text"));
    assert.equal(outage.status, 503);
    assert.equal(outage.body.result.structuredContent.error.code, "unavailable");
    assert.ok(!JSON.stringify(outage.body).includes(source));
    await free(a, b);
    assert.equal(store.commands.length, before + 1);
    store.setAvailable(true);
    const resumed = await post(b, tool("format_text"));
    assert.equal(resumed.status, 200);
    assert.equal(await store.redis("GET", key), "2");
  });

  await t.test("missing production credentials fail closed for formatting only", async () => {
    const before = store.commands.length;
    const unconfigured = await store.startReader({ UPSTASH_REDIS_REST_TOKEN: "" });
    const denied = await post(unconfigured, tool("open_reader"));
    assert.equal(denied.status, 503);
    const listed = await post(unconfigured, rpc("tools/list"));
    assert.equal(listed.body.result.tools.length, 2);
    assert.equal(store.commands.length, before);
  });
});
