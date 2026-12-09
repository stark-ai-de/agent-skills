import { setTimeout as waitForTimeout } from "node:timers/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { LIMITS } from "../src/core.mjs";

const receiveReply = (waiting, id) => {
  const { promise, resolve } = Promise.withResolvers();
  waiting.set(id, resolve);

  return promise;
};

const start = async function start(t) {
  const child = spawn(process.execPath, [entry], { stdio: ["pipe", "pipe", "pipe"] });
  const closed = once(child, "close");

  let errors = "";
  let output = "";
  let partial = "";

  const waiting = new Map();
  const messages = [];
  child.stdin.on("error", () => {});
  child.stderr.on("data", (chunk) => {
    errors += chunk;
  });
  child.stdout.on("data", (chunk) => {
    output += chunk;
    partial += chunk;
    let newline;

    while ((newline = partial.indexOf("\n")) !== -1) {
      const message = JSON.parse(partial.slice(0, newline));
      partial = partial.slice(newline + 1);
      messages.push(message);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });
  const receive = (id) => receiveReply(waiting, id);
  t.after(async () => {
    child.kill();
    await closed;
  });
  const ready = receive(0);
  child.stdin.write(
    `${JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "stdio-limit-test", version: "1.0.0" },
      },
    })}\n`,
  );
  const { result } = await ready;

  assert.ok(result.serverInfo);
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');

  return { child, closed, receive, messages, output: () => output, errors: () => errors };
};

const request = function request(id, bytes, name = "sample") {
  const message = {
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: "validate_skill_metadata",
      arguments: { frontmatter: `name: ${name}\ndescription: Example`, directory_name: name },
      _meta: { padding: "" },
    },
  };

  const padding = bytes - Buffer.byteLength(JSON.stringify(message));
  assert.ok(padding >= 0);
  message.params._meta.padding = "x".repeat(padding);
  const frame = Buffer.from(JSON.stringify(message));
  assert.equal(frame.length, bytes);

  return frame;
};

const entry = fileURLToPath(new URL("../src/stdio.mjs", import.meta.url));

const assertValidReply = async (reply) => {
  const { result } = await reply;

  assert.equal(result.structuredContent.valid, true);
};

test(
  "stdio accepts exactly 128 KiB and coalesced individually bounded requests",
  { timeout: 10_000 },
  async (t) => {
    const client = await start(t);
    const reply = client.receive(1);
    client.child.stdin.write(Buffer.concat([request(1, LIMITS.requestBytes), Buffer.from("\n")]));
    await assertValidReply(reply);

    const second = client.receive(2);
    const third = client.receive(3);

    client.child.stdin.write(
      Buffer.concat([request(2, 70_000), Buffer.from("\n"), request(3, 70_000), Buffer.from("\n")]),
    );
    await assertValidReply(second);
    await assertValidReply(third);
    const manifest = client.receive(4);
    client.child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "validate_plugin_manifest",
          arguments: {
            format: "openai-native",
            manifest_json: JSON.stringify({ name: "example", version: "1.0.0" }),
          },
        },
      })}\n`,
    );
    await assertValidReply(manifest);
    assert.equal(client.errors(), "");
  },
);

test(
  "stdio preserves fragmented UTF-8 and accepts 64 supplementary Unicode codepoints",
  { timeout: 10_000 },
  async (t) => {
    const client = await start(t);
    const frame = request(1, 1000, "café");
    const split = frame.indexOf(Buffer.from("é")) + 1;
    const reply = client.receive(1);
    client.child.stdin.write(frame.subarray(0, split));
    await waitForTimeout(20);
    client.child.stdin.write(Buffer.concat([frame.subarray(split), Buffer.from("\n")]));
    await assertValidReply(reply);
    const unicode = client.receive(2);
    client.child.stdin.write(Buffer.concat([request(2, 2000, "𐐨".repeat(64)), Buffer.from("\n")]));
    await assertValidReply(unicode);
  },
);

for (const [bytes, complete] of [
  [131_073, true],
  [140_208, true],
  [131_073, false],
]) {
  test(
    `stdio closes on ${bytes}-byte ${complete ? "complete" : "incomplete"} input without calling a tool`,
    { timeout: 10_000 },
    async (t) => {
      const client = await start(t);
      const frame = request(1, bytes);
      client.child.stdin.write(frame.subarray(0, 50_000));
      client.child.stdin.write(frame.subarray(50_000, 100_000));
      client.child.stdin.write(
        Buffer.concat([frame.subarray(100_000), Buffer.from(complete ? "\n" : "")]),
      );
      const [code] = await client.closed;
      assert.equal(code, 1);
      assert.equal(
        client.messages.some((message) => message.id === 1),
        false,
      );
      assert.equal(client.errors(), "MCP input exceeds 128 KiB\n");
      assert.equal(client.output().includes("padding"), false);
    },
  );
}

test(
  "stdio exits after its output reader closes while the input writer stays open",
  { timeout: 10_000 },
  async (t) => {
    const client = await start(t);
    client.child.stdout.destroy();
    client.child.stdin.write('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');

    const timeout = new AbortController();

    try {
      const [code] = await Promise.race([
        client.closed,
        waitForTimeout(3000, undefined, { signal: timeout.signal }).then(() => {
          throw new Error("child did not exit");
        }),
      ]);

      assert.equal(code, 0);
    } finally {
      timeout.abort();
    }
  },
);
