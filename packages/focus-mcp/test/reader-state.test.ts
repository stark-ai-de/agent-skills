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
  first.receive({ kind: "result", result: formatted });
  first.receive({ kind: "input", input: opening });
  const second = new ReaderController();
  second.receive({ kind: "input", input: opening });
  second.receive({ kind: "result", result: formatted });
  assert.deepEqual(first.snapshot(), second.snapshot());
  assert.equal(first.snapshot().displayMarkdown, "**orig**inal");
});

test("original view updates pending controls without a call", () => {
  const calls: unknown[] = [];

  const reader = new ReaderController((args) => {
    calls.push(args);

    return Promise.resolve(formatted);
  });

  reader.receive({ kind: "input", input: opening });
  reader.receive({ kind: "result", result: formatted });
  reader.edit({ kind: "enabled", enabled: false });
  reader.edit({ kind: "ratio", prefixRatio: 0.7 });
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

  reader.receive({ kind: "input", input: opening });
  reader.receive({ kind: "result", result: formatted });
  reader.edit({ kind: "ratio", prefixRatio: 0.6 });
  const one = reader.refresh();
  reader.edit({ kind: "ratio", prefixRatio: 0.7 });
  reader.refresh();
  requests[0]?.resolve({
    ...formatted,
    markdown: "stale",
    options: { ...opening.options, prefixRatio: 0.6 },
  });
  await setImmediate();
  requests[1]?.resolve({
    ...formatted,
    markdown: "latest",
    options: { ...opening.options, prefixRatio: 0.7 },
  });
  await setImmediate();
  await one;
  assert.equal(reader.snapshot().displayMarkdown, "latest");
  assert.equal(reader.snapshot().original, "original");
});

test("restoration without source disables recomputation and original copy", () => {
  const reader = new ReaderController();
  reader.receive({ kind: "result", result: formatted });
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

  reader.receive({ kind: "input", input: opening });
  await reader.refresh();
  assert.equal(observedSignal?.aborted, true);
  assert.equal(reader.snapshot().original, "original");
  assert.match(reader.snapshot().status, /unavailable/iu);
});

test("explicit retry after a transient opening error uses the selected source and settings", async () => {
  let calls = 0;

  const reader = new ReaderController((args) => {
    calls += 1;
    assert.deepEqual(args, opening);

    return Promise.resolve(formatted);
  });

  reader.receive({ kind: "unavailable" });
  reader.receive({ kind: "input", input: opening });
  assert.equal(reader.snapshot().canRetry, true);
  assert.equal(calls, 0);
  await reader.refresh();
  assert.equal(reader.snapshot().displayMarkdown, formatted.markdown);
  assert.equal(reader.snapshot().canRetry, false);
  assert.equal(calls, 1);
});

for (const resultFirst of [false, true]) {
  test(`late opening notifications preserve a corrected source after a failed refresh (${resultFirst ? "result" : "input"} first)`, async () => {
    const reader = new ReaderController(() => Promise.reject(new Error("Unavailable")));

    if (resultFirst) {
      reader.receive({ kind: "result", result: formatted });
    } else {
      reader.receive({ kind: "input", input: opening });
    }

    reader.edit({ kind: "source", markdown: "corrected" });
    await reader.refresh();
    const failed = reader.snapshot();
    reader.receive({ kind: "input", input: opening });
    reader.receive({ kind: "result", result: formatted });
    reader.receive({ kind: "unavailable" });
    reader.receive({ kind: "invalid" });
    assert.deepEqual(reader.snapshot(), failed);
    assert.equal(failed.original, "corrected");
    assert.equal(failed.displayMarkdown, "corrected");
    assert.equal(failed.canRetry, true);
    assert.equal(failed.canCopyFormatted, false);
  });
}

test("returning to Formatted reuses the result for matching source and options", async () => {
  let calls = 0;

  const reader = new ReaderController(() => {
    calls += 1;

    return Promise.resolve(formatted);
  });

  reader.receive({ kind: "input", input: opening });
  reader.receive({ kind: "result", result: formatted });
  reader.edit({ kind: "enabled", enabled: false });
  await reader.refresh();
  reader.edit({ kind: "ratio", prefixRatio: 0.7 });
  reader.edit({ kind: "ratio", prefixRatio: 0.5 });
  reader.edit({ kind: "enabled", enabled: true });
  await reader.refresh();
  assert.equal(calls, 0);
  assert.equal(reader.snapshot().status, "Formatted");
  assert.equal(reader.snapshot().canCopyFormatted, true);
});
