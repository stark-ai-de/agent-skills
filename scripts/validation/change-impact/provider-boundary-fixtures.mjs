import assert from "node:assert/strict";
import { rank } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/rank.mjs";

const checkStreamLimit = (check, packet) =>
  check("oversized streamed responses cancel before draining the source", async () => {
    let chunks = 0;
    let cancelled = false;

    const result = await rank(packet, {
      apiKey: "fixture-only",
      transport: async () =>
        new Response(
          new ReadableStream(
            {
              pull(controller) {
                chunks += 1;
                controller.enqueue(new Uint8Array(65_536));
              },
              cancel() {
                cancelled = true;
              },
            },
            { highWaterMark: 0 },
          ),
        ),
    });

    assert.equal(cancelled, true);
    assert.equal(chunks, 17);
    assert.equal(result.status, "incomplete");
    assert.equal(result.usage.attempts, 1);
    assert.equal(result.usage.costComplete, false);
    assert.equal(result.records.length, 0);
  });

const checkDeclaredLimits = (check, packet) =>
  check("oversized declared responses and HTTP errors cancel without reading", async () => {
    await Promise.all(
      [200, 503].map(async (status) => {
        let chunks = 0;
        let cancelled = false;

        const result = await rank(packet, {
          apiKey: "fixture-only",
          transport: async () =>
            new Response(
              new ReadableStream(
                {
                  pull(controller) {
                    chunks += 1;
                    controller.enqueue(new Uint8Array(16));
                  },
                  cancel() {
                    cancelled = true;
                  },
                },
                { highWaterMark: 0 },
              ),
              { status, headers: { "content-length": "1048577" } },
            ),
        });

        assert.equal(cancelled, true);
        assert.equal(chunks, 0);
        assert.equal(result.status, "incomplete");
      }),
    );
  });

const checkLongRetry = (check, packet) =>
  check("Retry-After HTTP dates honor the five-second ceiling", async () => {
    const result = await rank(packet, {
      apiKey: "fixture-only",
      transport: async () =>
        new Response("busy", {
          status: 429,
          headers: { "retry-after": new Date(Date.now() + 60_000).toUTCString() },
        }),
      sleep: async () => assert.fail("A retry beyond the budget must not sleep"),
    });

    assert.equal(result.usage.attempts, 1);
    assert.ok(result.errors.some((error) => error.reason === "retry-window-exceeds-budget"));
  });

const checkShortRetry = (check, packet, successfulTransport) =>
  check(
    "short HTTP-date retries use the actual delay and cancel the busy body",
    async () => {
      const { now } = Date;
      const instant = Date.UTC(2026, 0, 1);
      Date.now = () => instant;
      let calls = 0;
      let cancelled = false;
      const delays = [];

      try {
        const result = await rank(packet, {
          apiKey: "fixture-only",
          sleep: async (ms) => delays.push(ms),
          transport: async (...args) => {
            calls += 1;

            return calls === 1
              ? new Response(
                  new ReadableStream({
                    cancel() {
                      cancelled = true;
                    },
                  }),
                  {
                    status: 529,
                    headers: { "retry-after": new Date(instant + 3000).toUTCString() },
                  },
                )
              : successfulTransport(...args);
          },
        });

        assert.equal(cancelled, true);
        assert.deepEqual(delays, [3000]);
        assert.equal(result.status, "ranked");
        assert.equal(result.usage.costComplete, false);
      } finally {
        Date.now = now;
      }
    },
  );

export const checkProviderBoundaries = async (check, packet, successfulTransport) => {
  await checkStreamLimit(check, packet);
  await checkDeclaredLimits(check, packet);
  await checkLongRetry(check, packet);
  await checkShortRetry(check, packet, successfulTransport);
};
