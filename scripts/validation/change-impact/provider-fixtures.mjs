import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";
import { collect } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import {
  buildRequests,
  rank,
  validateResponse,
} from "../../../incubator/skills/engineering-workflows/change-impact/scripts/rank.mjs";

const responseFor = function responseFor(request) {
  return {
    model: MODEL,
    usage: { input_tokens: 123, output_tokens: 0 },
    answers: Object.fromEntries(
      request.items.map(({ key }) => [
        key,
        {
          type: "choice",
          choice: "unrelated",
          probabilities: {
            old_assumption: 0.01,
            compatible: 0.01,
            unrelated: 0.97,
            uncertain: 0.01,
          },
          confidence: 0.95,
        },
      ]),
    ),
  };
};

const fakeTransport = function fakeTransport(requests, override) {
  let calls = 0;

  return async (_url, options) => {
    const request = requests.find((r) => JSON.stringify(r.body) === options.body);
    assert.ok(request);
    assert.equal(options.redirect, "error");
    calls += 1;

    if (override) {
      return await override(calls, request);
    }

    return Response.json(responseFor(request), { status: 200 });
  };
};

const checkAccess = async (check, fixture, requests) => {
  const { packet } = fixture;

  await check("payload batches stay within byte limits and exclude absolute roots", () => {
    assert.ok(requests.length > 0);

    for (const request of requests) {
      const body = JSON.stringify(request.body);
      assert.ok(Buffer.byteLength(body) <= 24_000);
      assert.ok(!body.includes(fixture.root));

      for (const { key } of request.items) {
        assert.ok(request.body.questions[key].instructions.includes(`state.excerpts.${key}`));
      }
    }
  });

  await check("valid offline provider fixture returns all pairs", async () => {
    const result = await rank(packet, {
      apiKey: "fixture-only",
      transport: fakeTransport(requests),
    });

    assert.equal(result.status, "ranked");
    assert.equal(result.records.length, packet.candidates.length);
    assert.equal(result.coverage.pendingPairs, 0);
    assert.equal(result.usage.inputTokens, 123 * requests.length);
  });
  await check("missing credential never invokes provider", async () => {
    const result = await rank(packet, {
      apiKey: "",
      transport: () => {
        throw new Error("must not call");
      },
    });

    assert.equal(result.status, "incomplete");
    assert.equal(result.usage.attempts, 0);
  });
};

const checkResponses = async (check, requests) => {
  await check("model drift, malformed probabilities and missing answers rejected", () => {
    const [request] = requests;

    for (const mutate of [
      (v) => {
        v.model = "other";
      },
      (v) => {
        Reflect.deleteProperty(v.answers, request.items[0].key);
      },
      (v) => {
        v.answers[request.items[0].key].probabilities.unrelated = -1;
      },
      (v) => {
        v.answers[request.items[0].key].choice = "old_assumption";
      },
      (v) => {
        v.usage = {};
      },
    ]) {
      const value = responseFor(request);
      mutate(value);
      assert.throws(() => validateResponse(value, request));
    }
  });
  await check(
    "provider probability rounding is tolerated without accepting bad distributions",
    () => {
      const [request] = requests;
      const rounded = responseFor(request);
      rounded.answers[request.items[0].key].probabilities.unrelated = 0.96;
      assert.equal(validateResponse(rounded, request).records[0].probabilities.unrelated, 0.96);
      rounded.answers[request.items[0].key].probabilities.unrelated = 0.8;
      assert.throws(() => validateResponse(rounded, request), /distribution/u);
    },
  );
};

const checkRequestLimits = async (check, packet) => {
  await check("timeout aborts transport and preserves incomplete evidence", async () => {
    const keepAlive = setInterval(() => {
      // Keep the fixture alive while its unrefed deadline runs.
    }, 100);

    try {
      const result = await rank(packet, {
        apiKey: "fixture-only",
        timeoutMs: 5,
        transport: async (_url, { signal }) => {
          const { promise, reject } = Promise.withResolvers();
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });

          return await promise;
        },
      });

      assert.equal(result.status, "incomplete");
      assert.equal(result.usage.attempts, 1);
      assert.equal(result.usage.costComplete, false);
    } finally {
      clearInterval(keepAlive);
    }
  });
  await check("retry budget counts attempts and keeps accounting incomplete", async () => {
    const result = await rank(packet, {
      apiKey: "fixture-only",
      maxRequests: 2,
      sleep: async () => {
        // Simulate retry delays without waiting.
      },
      transport: () => Promise.resolve(new Response("upstream", { status: 429 })),
    });

    assert.equal(result.usage.attempts, 2);
    assert.equal(result.usage.costComplete, false);
    assert.equal(result.status, "incomplete");
    assert.ok(result.errors.some((e) => e.reason === "request-budget"));
  });
};

const checkTransportFailures = async (check, packet) => {
  await check("HTTP errors and exception details never expose provider text", async () => {
    const value = "DO_NOT_ECHO_SYNTHETIC_PROVIDER_BODY";

    await Promise.all(
      [
        () => Promise.resolve(new Response(value, { status: 503 })),
        () => Promise.reject(new Error(value)),
      ].map(async (transport) => {
        const result = await rank(packet, { apiKey: "fixture-only", transport });
        assert.equal(result.status, "incomplete");
        assert.equal(result.usage.costComplete, false);
        assert.ok(!JSON.stringify(result).includes(value));
      }),
    );
  });
  await check("long provider retry delay stops the bounded pass", async () => {
    const result = await rank(packet, {
      apiKey: "fixture-only",
      transport: () =>
        Promise.resolve(new Response("", { status: 529, headers: { "retry-after": "120" } })),
      sleep: () => Promise.reject(new Error("must not wait")),
    });

    assert.equal(result.usage.attempts, 1);
    assert.ok(result.errors.some((e) => e.reason === "retry-window-exceeds-budget"));
  });
};

const checkSnapshot = async (check, fixture, packet) => {
  await check("snapshot changes during provider work remain incomplete", async () => {
    const work = collect({ ...packet.options, head: "WORKTREE" });
    const workRequests = buildRequests(work);

    const result = await rank(work, {
      apiKey: "fixture-only",
      transport: fakeTransport(workRequests, (_call, request) => {
        fs.writeFileSync(path.join(fixture.root, "extra.txt"), "changed");

        return Response.json(responseFor(request));
      }),
    });

    assert.equal(result.status, "incomplete");
    assert.ok(result.errors.some((e) => e.reason === "snapshot-changed"));
    fs.unlinkSync(path.join(fixture.root, "extra.txt"));
  });
};

export const checkProviderFixtures = async (check, fixture, requests) => {
  const { packet } = fixture;

  await checkAccess(check, fixture, requests);
  await checkResponses(check, requests);
  await checkRequestLimits(check, packet);
  await checkTransportFailures(check, packet);
  await checkSnapshot(check, fixture, packet);
};
