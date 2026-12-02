import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { ReaderController } from "../src/reader/controller.ts";

const opening = {
  markdown: "original",
  options: { enabled: true, prefixRatio: 0.5, minWordLength: 3 },
};

const formatted = {
  schemaVersion: 1 as const,
  ok: true as const,
  markdown: "**orig**inal",
  options: opening.options,
  changed: true,
  inputBytes: 8,
  outputBytes: 12,
  formatterVersion: "1",
  serviceVersion: "1",
};

test("hydrates correctly for either complete-notification order", () => {
  const first = new ReaderController();
  first.receiveResult(formatted);
  first.receiveInput(opening);
  const second = new ReaderController();
  second.receiveInput(opening);
  second.receiveResult(formatted);
  assert.deepEqual(first.snapshot(), second.snapshot());
  assert.equal(first.snapshot().displayMarkdown, "**orig**inal");
});

test("original view updates pending controls without a call", () => {
  const calls: unknown[] = [];

  const reader = new ReaderController((args) => {
    calls.push(args);

    return Promise.resolve(formatted);
  });

  reader.receiveInput(opening);
  reader.receiveResult(formatted);
  reader.setEnabled(false);
  reader.setRatio(0.7);
  assert.equal(reader.snapshot().displayMarkdown, "original");
  assert.equal(calls.length, 0);
});

test("discards stale replies and preserves source on failure", async () => {
  const requests: PromiseWithResolvers<typeof formatted>[] = [];

  const reader = new ReaderController(() => {
    const request = Promise.withResolvers<typeof formatted>();
    requests.push(request);

    return request.promise;
  });

  reader.receiveInput(opening);
  reader.receiveResult(formatted);
  reader.setRatio(0.6);
  const one = reader.refresh();
  reader.setRatio(0.7);
  reader.refresh();
  requests[0]?.resolve({
    ...formatted,
    markdown: "stale",
    options: { ...opening.options, prefixRatio: 0.6 },
  });
  await one;
  await setImmediate();
  requests[1]?.resolve({
    ...formatted,
    markdown: "latest",
    options: { ...opening.options, prefixRatio: 0.7 },
  });
  await setImmediate();
  assert.notEqual(reader.snapshot().displayMarkdown, "stale");
  assert.equal(reader.snapshot().original, "original");
});

test("restoration without source disables recomputation and original copy", () => {
  const reader = new ReaderController();
  reader.receiveResult(formatted);
  assert.equal(reader.snapshot().canRecompute, false);
  assert.equal(reader.snapshot().canCopyOriginal, false);
  assert.match(reader.snapshot().status, /paste|reopen/iu);
});

test("timeout aborts the active SDK call and keeps the original available", async () => {
  let observedSignal: AbortSignal | undefined;

  const reader = new ReaderController((_args, signal) => {
    observedSignal = signal;

    return Promise.withResolvers<typeof formatted>().promise;
  }, 5);

  reader.receiveInput(opening);
  await reader.refresh();
  assert.equal(observedSignal?.aborted, true);
  assert.equal(reader.snapshot().original, "original");
  assert.match(reader.snapshot().status, /unavailable/iu);
});
