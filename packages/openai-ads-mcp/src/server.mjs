import { createServer } from "node:http";
import { promisify } from "node:util";
import { Readable } from "node:stream";
import { loadConfig } from "./config.mjs";
import { createApplication } from "./http.mjs";

const proxyHeaders = new Set([
  "x-ads-client-address",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-vercel-forwarded-for",
  "x-real-ip",
]);

const validTarget = (rawPath, host, publicHost) => {
  const localHealth =
    rawPath === "/health" && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(host);

  return (
    rawPath.startsWith("/") &&
    !rawPath.startsWith("//") &&
    !rawPath.includes("\\") &&
    (host === publicHost || localHealth)
  );
};

const webRequest = (request, response, url) => {
  const controller = new AbortController();

  request.on("aborted", () => controller.abort());
  response.on("close", () => {
    if (!response.writableFinished) {
      controller.abort();
    }
  });

  const headers = new Headers();

  for (const [key, value] of Object.entries(request.headers)) {
    if (value !== undefined && !proxyHeaders.has(key)) {
      headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
  }

  headers.set("x-ads-client-address", request.socket.remoteAddress || "unknown");

  const options = { method: request.method, headers, signal: controller.signal };

  if (!["GET", "HEAD"].includes(request.method)) {
    options.body = Readable.toWeb(request);
    options.duplex = "half";
  }

  return new Request(url, options);
};

const sendResponse = (response, result) => {
  const headers = Object.fromEntries(result.headers);
  const cookies = result.headers.getSetCookie();

  if (cookies.length) {
    headers["set-cookie"] = cookies;
  }

  response.writeHead(result.status, headers);

  if (!result.body) {
    response.end();

    return;
  }

  const stream = Readable.fromWeb(result.body);

  stream.on("error", () => response.destroy());
  response.on("close", () => stream.destroy());
  stream.pipe(response);
};

const requestHandler =
  ({ config, application, publicHost }) =>
  async (request, response) => {
    const rawPath = request.url || "/";
    const host = request.headers.host || "";

    if (!validTarget(rawPath, host, publicHost)) {
      response.writeHead(400, {
        "content-type": "text/plain",
        "cache-control": "no-store",
        connection: "close",
      });
      response.end("Invalid request host or path.");

      return;
    }

    try {
      const input = webRequest(request, response, new URL(rawPath, config.publicOrigin));
      const result = await application.handle(input);

      sendResponse(response, result);
    } catch {
      if (!response.headersSent) {
        response.writeHead(500, { "content-type": "text/plain", "cache-control": "no-store" });
      }

      response.end("Request failed.");
    }
  };

export const createNodeServer = ({ config, application }) => {
  const publicHost = new URL(config.publicOrigin).host;

  const server = createServer(
    { maxHeaderSize: 16_384, requestTimeout: 15_000, headersTimeout: 10_000 },
    requestHandler({ config, application, publicHost }),
  );

  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 1000;

  return server;
};

export const startServer = async (config = loadConfig()) => {
  const application = await createApplication({ config });
  const server = createNodeServer({ config, application });
  const { promise, resolve, reject } = Promise.withResolvers();

  try {
    server.once("error", reject);
    server.listen(config.port, config.host, resolve);
    await promise;
  } catch (error) {
    await application.close();
    throw error;
  }

  return {
    server,
    application,
    async close() {
      try {
        await promisify(server.close).call(server);
      } finally {
        await application.close();
      }
    },
  };
};

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  try {
    const running = await startServer();
    console.error("stark AI Ads MCP is ready.");
    let shuttingDown = false;

    const stop = async () => {
      if (shuttingDown) {
        return;
      }

      shuttingDown = true;

      const timer = setTimeout(() => process.exit(1), 10_000);
      timer.unref();
      await running.close();
      clearTimeout(timer);
    };

    process.on("SIGTERM", stop);
    process.on("SIGINT", stop);
  } catch {
    // Driver and filesystem diagnostics can contain database identities or secret paths.
    console.error(
      "stark AI Ads failed to start. Check configuration, database connectivity and migration history.",
    );
    process.exitCode = 1;
  }
}
