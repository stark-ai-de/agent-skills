import { HttpError } from "./http-utils.mjs";
import { MCP_RESPONSE_BYTES } from "./http-limits.mjs";

const LEASE_TTL_MS = 150_000;

export const deadline = function deadline(milliseconds, parentSignal) {
  const controller = new AbortController();

  const timeout = new HttpError(
    504,
    "Request timed out. Inspect Ads state before retrying a write.",
  );

  const timer = setTimeout(() => controller.abort(timeout), milliseconds);
  timer.unref();

  const signal = parentSignal
    ? AbortSignal.any([parentSignal, controller.signal])
    : controller.signal;

  const { promise: expired, reject: rejectExpired } = Promise.withResolvers();
  const abort = () => rejectExpired(signal.reason ?? timeout);
  signal.addEventListener("abort", abort, { once: true });

  if (signal.aborted) {
    abort();
  }
  // A stream can be canceled without a pending read; its timer still aborts fetches.

  expired.catch(() => {
    // The original work owns its error; cleanup must remain bounded.
  });

  return {
    signal,
    expiresAt: Date.now() + milliseconds,
    run: (promise) => Promise.race([promise, expired]),
    dispose() {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    },
  };
};

export const withSignal = function withSignal(fetchImpl, signal) {
  return (url, options = {}) => {
    const combined = options.signal ? AbortSignal.any([signal, options.signal]) : signal;
    combined.throwIfAborted();

    return fetchImpl(url, { ...options, signal: combined });
  };
};

export const acquireLease = async function acquireLease(store, scope, ownerId, limit = 6) {
  const id = await store.acquireLease({
    scope,
    ownerId,
    limit,
    globalLimit: 128,
    ttlMs: LEASE_TTL_MS,
  });

  if (!id) {
    return null;
  }

  let released;

  return () => {
    // A failed cleanup leaves its bounded lease in place; it never permits more work.
    released ??= store.releaseLease(id).catch(() => {
      // The original work owns its error; cleanup must remain bounded.
    });

    return released;
  };
};

const budgetedStream = (reader, budget, release) => {
  let finished = false;
  let bytes = 0;

  const finish = async () => {
    if (finished) {
      return;
    }

    finished = true;
    budget.dispose();
    await release();
  };

  return new ReadableStream({
    async pull(controller) {
      try {
        const next = await budget.run(reader.read());

        if (finished) {
          return;
        }

        if (next.done) {
          await finish();
          controller.close();
        } else {
          bytes += next.value.byteLength;

          if (bytes > MCP_RESPONSE_BYTES) {
            throw new HttpError(
              502,
              "Response exceeded the delivery limit. Inspect state before retrying a write.",
            );
          }

          controller.enqueue(next.value);
        }
      } catch (error) {
        if (finished) {
          return;
        }
        // A transport's cancellation hook must not extend the request deadline.
        // Active Ads work keeps its independent lease until it actually settles.

        reader.cancel(error).catch(() => {
          // The original work owns its error; cleanup must remain bounded.
        });
        await finish();
        controller.error(error);
      }
    },
    async cancel(reason) {
      reader.cancel(reason).catch(() => {
        // The original work owns its error; cleanup must remain bounded.
      });
      await finish();
    },
  });
};

export const holdResponse = async function holdResponse(
  response,
  budget,
  release = () => Promise.resolve(),
) {
  if (!response.body) {
    budget.dispose();
    await release();

    return response;
  }

  const body = budgetedStream(response.body.getReader(), budget, release);

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};
