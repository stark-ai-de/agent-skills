import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createFormattingBudget } from "../src/rate-budget.ts";

const syntheticReply = (payload: Parameters<typeof Response.json>[0]) =>
  Promise.resolve(Response.json(payload));

test("unsafe configuration and invalid store responses fail closed without retries", async () => {
  const env = {
    UPSTASH_REDIS_REST_URL: "https://redis.example/",
    UPSTASH_REDIS_REST_TOKEN: "synthetic-token",
    FOCUS_RATE_LIMIT_NAMESPACE: "synthetic",
  };

  const { signal } = new AbortController();

  await Promise.all(
    [
      { UPSTASH_REDIS_REST_URL: "http://redis.example" },
      { UPSTASH_REDIS_REST_URL: "https://u:p@redis.example" },
      { UPSTASH_REDIS_REST_TOKEN: "" },
      { FOCUS_RATE_LIMIT_NAMESPACE: "" },
      { RATE_LIMIT_PER_MINUTE: "0" },
      { RATE_LIMIT_PER_MINUTE: "NaN" },
      { RATE_LIMIT_PER_MINUTE: "2.5" },
    ].map(async (change) => {
      let calls = 0;

      const reserve = createFormattingBudget({ ...env, ...change }, () => {
        calls += 1;

        return syntheticReply({ result: 0 });
      });

      await assert.rejects(() => reserve(signal), { code: "unavailable" });
      assert.equal(calls, 0);
    }),
  );

  await Promise.all(
    [
      null,
      { error: "secret-store-detail" },
      {},
      { result: -1 },
      { result: "0" },
      { result: 60_001 },
    ].map(async (payload) => {
      let calls = 0;

      const reserve = createFormattingBudget(env, (_url, init) => {
        calls += 1;
        assert.equal(init?.redirect, "error");
        assert.deepEqual(JSON.parse(String(init?.body)).slice(-2), [120, 60_000]);

        return syntheticReply(payload);
      });

      await assert.rejects(() => reserve(signal), {
        code: "unavailable",
        message: "Reader admission is unavailable.",
      });
      assert.equal(calls, 1);
    }),
  );
});

test("a stalled Redis REST request is aborted once and fails closed", async () => {
  let calls = 0;
  let storeSignal: AbortSignal | undefined;

  const reserve = createFormattingBudget(
    {
      UPSTASH_REDIS_REST_URL: "https://redis.example/",
      UPSTASH_REDIS_REST_TOKEN: "synthetic-token",
      FOCUS_RATE_LIMIT_NAMESPACE: "synthetic",
    },
    async (_url, init) => {
      calls += 1;
      storeSignal = init?.signal ?? undefined;
      await delay(4000, undefined, { signal: storeSignal });

      return Response.json({ result: 0 });
    },
  );

  await assert.rejects(() => reserve(new AbortController().signal), { code: "unavailable" });
  assert.equal(storeSignal?.aborted, true);
  assert.equal(calls, 1);
});
