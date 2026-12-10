import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";

export const requestRpc = async (target, { method, params = {} }) => {
  const response = await target.send(
    new Request(target.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );

  const text = await response.text();
  assert.equal(response.status, 200, text);
  const data = text.split("\n").find((line) => line.startsWith("data:"));

  return JSON.parse(data ? data.slice(5).trim() : text);
};

export const startFocusTarget = async (context) => {
  const child = fork(new URL("focus-process.mjs", import.meta.url), {
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });

  context.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
  });

  const [port] = await once(child, "message", { signal: AbortSignal.timeout(10_000) });

  return {
    send: fetch,
    url: `http://127.0.0.1:${port}/focus/mcp`,
  };
};
