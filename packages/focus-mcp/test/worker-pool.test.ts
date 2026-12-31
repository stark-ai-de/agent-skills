import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { getEventListeners } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { shutdownFormatterPool } from "../dist/index.js";
import { pooledFormatMarkdown } from "../dist/worker-pool.js";
import { DEFAULT_OPTIONS } from "../src/reader-options.ts";

test("shutdown rejects active and queued jobs with unavailable", async (t) => {
  t.after(shutdownFormatterPool);
  const activeSignal = new AbortController();
  const queuedSignal = new AbortController();

  const active = [
    pooledFormatMarkdown("# One", DEFAULT_OPTIONS, activeSignal.signal),
    pooledFormatMarkdown("# Two", DEFAULT_OPTIONS),
  ];

  const queued = pooledFormatMarkdown("# Three", DEFAULT_OPTIONS, queuedSignal.signal);

  assert.equal(getEventListeners(activeSignal.signal, "abort").length, 1);
  assert.equal(getEventListeners(queuedSignal.signal, "abort").length, 1);

  const rejections = [...active, queued].map((promise) =>
    assert.rejects(promise, { name: "ReaderContractError", code: "unavailable" }),
  );

  await shutdownFormatterPool();
  await Promise.all(rejections);

  assert.equal(getEventListeners(activeSignal.signal, "abort").length, 0);
  assert.equal(getEventListeners(queuedSignal.signal, "abort").length, 0);
});

test("shutdown is idempotent and a later call creates a fresh pool", async (t) => {
  t.after(shutdownFormatterPool);

  await shutdownFormatterPool();
  const result = await pooledFormatMarkdown("Hello reading world", DEFAULT_OPTIONS);

  assert.equal(result.changed, true);
  await Promise.all([shutdownFormatterPool(), shutdownFormatterPool()]);
});

test("cancelling active and queued jobs leaves the pool usable", async (t) => {
  t.after(shutdownFormatterPool);
  const activeSignal = new AbortController();
  const queuedSignal = new AbortController();
  const active = pooledFormatMarkdown("# One", DEFAULT_OPTIONS, activeSignal.signal);
  pooledFormatMarkdown("# Two", DEFAULT_OPTIONS);
  const queued = pooledFormatMarkdown("# Three", DEFAULT_OPTIONS, queuedSignal.signal);

  activeSignal.abort();
  queuedSignal.abort();

  await assert.rejects(active, {
    name: "ReaderContractError",
    code: "unavailable",
    message: "Request was cancelled.",
  });
  await assert.rejects(queued, {
    name: "ReaderContractError",
    code: "unavailable",
    message: "Request was cancelled.",
  });

  const result = await pooledFormatMarkdown("Hello reading world", DEFAULT_OPTIONS);

  assert.equal(result.changed, true);
});

test("a process using the formatter exits naturally after shutdown", async () => {
  const indexUrl = new URL("../dist/index.js", import.meta.url).href;
  const workerPoolUrl = new URL("../dist/worker-pool.js", import.meta.url).href;
  const directory = await mkdtemp(path.join(os.tmpdir(), "focus-worker-pool-"));
  const program = path.join(directory, "probe.mjs");

  try {
    await writeFile(
      program,
      `import { shutdownFormatterPool } from ${JSON.stringify(indexUrl)};
import { pooledFormatMarkdown } from ${JSON.stringify(workerPoolUrl)};
const result = await pooledFormatMarkdown("Hello reading world", {
  enabled: true,
  prefixRatio: 0.5,
  minWordLength: 3,
});
if (!result.changed) {
  throw new Error("Formatter did not change text");
}
await shutdownFormatterPool();
`,
    );

    const child = spawnSync(process.execPath, [program], {
      encoding: "utf-8",
      timeout: 5000,
    });

    assert.equal(child.error, undefined);
    assert.equal(child.status, 0, child.stderr);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
