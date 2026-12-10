import { attachDatabasePool } from "@vercel/functions";
import { loadConfig } from "./config.mjs";
import { createApplication } from "./http.mjs";
import { REQUEST_TIMEOUT_MS } from "./http-limits.mjs";
import { textResponse } from "./http-utils.mjs";
import { trustedRequest, oauthObservation, secureResponse } from "./vercel-request.mjs";
import { createDatabasePool } from "./storage/postgres.mjs";

const unavailable = function unavailable() {
  return textResponse("Service configuration or storage is unavailable.", 503, {
    "retry-after": "30",
    "cdn-cache-control": "no-store",
    "vercel-cdn-cache-control": "no-store",
  });
};

const beforeDeadline = async function beforeDeadline(promise, signal) {
  signal.throwIfAborted();
  const { promise: aborted, reject } = Promise.withResolvers();
  const onAbort = () => reject(signal.reason);

  signal.addEventListener("abort", onAbort, { once: true });

  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
};

const warmApplication = ({ poolFactory, attachPool, applicationFactory }) => {
  const get = async (config) => {
    if (!instance) {
      instance = (async () => {
        const pool = poolFactory(config);

        try {
          attachPool(pool);
          const app = await applicationFactory({ config: { ...config, pool } });

          return { app, pool };
        } catch {
          await pool.end().catch(() => {
            // Initialization failure remains the public error if pool cleanup also fails.
          });
          throw new Error("Application initialization failed.");
        }
      })();
      instance.catch(() => {
        instance = undefined;
      });
    }

    return instance;
  };

  let instance;

  const close = async () => {
    if (!instance) {
      return;
    }

    const current = await instance;
    instance = undefined;

    try {
      await current.app.close();
    } finally {
      await current.pool.end();
    }
  };

  return { get, close };
};

/** One bounded pg pool per warm function instance; durable state remains in PostgreSQL. */
export const createVercelHandler = ({
  env = process.env,
  configLoader = loadConfig,
  poolFactory = createDatabasePool,
  attachPool = attachDatabasePool,
  applicationFactory = createApplication,
  oauthLogger = (event) => console.info(JSON.stringify(event)),
} = {}) => {
  const application = warmApplication({ poolFactory, attachPool, applicationFactory });
  let config;

  return {
    async fetch(request) {
      const observe = (response) => {
        // Record only fixed route names, methods, status and error categories.
        // Never read or log query strings, headers, form bodies or credentials.
        const event = oauthObservation(request, response, config);

        if (event) {
          try {
            oauthLogger(event);
          } catch {
            // Logging must not interfere with authentication or response delivery.
          }
        }

        return response;
      };

      try {
        // Include cold-start schema verification in the same total invocation budget.
        // This signal remains valid until a returned SSE/body stream has completed.
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
        config ||= configLoader(env);
        const input = trustedRequest(new Request(request, { signal }), config, env);

        if (!input) {
          return observe(textResponse("Invalid request host or origin.", 400));
        }

        const { app } = await beforeDeadline(application.get(config), signal);
        signal.throwIfAborted();
        const response = await app.handle(input);
        // Keep separate Set-Cookie entries and the original ReadableStream intact.

        return observe(secureResponse(response));
      } catch {
        // Database/configuration errors can contain credentials or connection URLs.
        return observe(unavailable());
      }
    },
    close: application.close,
  };
};

const runtime = createVercelHandler();
export const handler = (request) => runtime.fetch(request);
