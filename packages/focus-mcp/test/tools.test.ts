import assert from "node:assert/strict";
import test from "node:test";
import { createToolHandler } from "../src/tools.ts";
import { setImmediate } from "node:timers/promises";
import { AdmissionController } from "../src/admission.ts";
import type { Formatter } from "../src/format.ts";

const testHandler = (formatter: Formatter) =>
  createToolHandler(formatter, undefined, async () => {});

const formatter = (
  markdown: string,
  options: { enabled: boolean; prefixRatio: number; minWordLength: number },
) =>
  Promise.resolve(
    options.enabled
      ? { markdown: `**${markdown}**`, changed: markdown.length > 0 }
      : { markdown, changed: false, skippedReason: "disabled" as const },
  );

test("returns formatted Markdown once with consistent success metadata", async () => {
  const result = await testHandler(formatter)({ markdown: "hello" });
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.ok, true);
  assert.equal(result.structuredContent.markdown, "**hello**");
  assert.equal(JSON.stringify(result.content).includes("**hello**"), false);
});

test("returns a structured handler error without echoing source", async () => {
  const source = "SECRET-SOURCE";

  const result = await testHandler(formatter)({
    markdown: source,
    options: { prefixRatio: 2 },
  });

  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent.error.code, "invalid-options");
  assert.equal(JSON.stringify(result).includes(source), false);
});

test("maps unexpected formatter contract failures to unavailable", async () => {
  const result = await testHandler(() =>
    Promise.resolve({
      markdown: "x",
      changed: false,
      skippedReason: "streaming",
    }),
  )({ markdown: "x" });

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "unavailable");
});

test("rejects output above two MiB", async () => {
  const result = await testHandler(() =>
    Promise.resolve({
      markdown: "x".repeat(2 * 1024 * 1024),
      changed: true,
    }),
  )({ markdown: "x" });

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "output-too-large");
});

test("the 2 MiB limit includes the complete encoded tool result", async () => {
  const maxBytes = 2 * 1024 * 1024;
  let formatted = "x".repeat(maxBytes - 512);
  const handle = testHandler(() => Promise.resolve({ markdown: formatted, changed: true }));
  const probe = await handle({ markdown: "x" });
  assert.equal(probe.isError, false);
  formatted += "x".repeat(maxBytes - Buffer.byteLength(JSON.stringify(probe)));
  const exact = await handle({ markdown: "x" });
  assert.equal(exact.isError, false);
  assert.equal(Buffer.byteLength(JSON.stringify(exact)), maxBytes);
  formatted += "x";
  const over = await handle({ markdown: "x" });
  assert.equal(over.isError, true);
  assert.equal(over.structuredContent.error.code, "output-too-large");
});

test("reserves once after validation and before formatting, including cancellation", async () => {
  const calls: string[] = [];

  const handle = createToolHandler(
    (markdown) => {
      calls.push("format");

      return Promise.resolve({ markdown, changed: false });
    },
    undefined,
    () => {
      calls.push("reserve");

      return Promise.resolve();
    },
  );

  await handle({ markdown: "invalid", options: { prefixRatio: 2 } });
  await handle({ markdown: "cancelled" }, AbortSignal.abort());
  assert.deepEqual(calls, []);
  await handle({ markdown: "valid" });
  assert.deepEqual(calls, ["reserve", "format"]);
});

for (const cancel of [true, false]) {
  test(`a ${cancel ? "cancelled" : "timed out"} reservation cannot start a worker`, async () => {
    const caller = new AbortController();
    const entered = Promise.withResolvers<AbortSignal>();
    const gate = Promise.withResolvers<undefined>();
    let formatted = false;

    const controller = new AdmissionController({
      workers: 1,
      maxQueued: 0,
      queueTimeoutMs: 200,
      executionTimeoutMs: 50,
      deadlineMs: 200,
    });

    const handle = createToolHandler(
      (markdown) => {
        formatted = true;

        return Promise.resolve({ markdown, changed: false });
      },
      controller,
      async (signal) => {
        entered.resolve(signal);
        await gate.promise;
      },
    );

    const active = handle({ markdown: "first" }, caller.signal);
    const signal = await entered.promise;
    const overflow = await handle({ markdown: "overflow" });
    assert.equal(overflow.structuredContent.error.code, "busy");

    if (cancel) {
      caller.abort();
    }

    const result = await active;
    assert.equal(result.structuredContent.error.code, cancel ? "unavailable" : "timeout");
    assert.equal(signal.aborted, true);
    gate.resolve(undefined);
    await setImmediate();
    assert.equal(formatted, false);
  });
}
