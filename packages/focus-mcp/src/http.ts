import type { IncomingMessage, ServerResponse } from "node:http";
import { access, readFile } from "node:fs/promises";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { MAX_HTTP_BYTES } from "./limits.js";
import { buildMcpServer } from "./mcp.js";
import { FORMATTER_VERSION, SERVICE_VERSION } from "./tools.js";

const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS ?? "https://chatgpt.com,https://chat.openai.com")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);

const allowedHosts = new Set(
  [
    ...(process.env.ALLOWED_HOSTS ?? "").split(","),
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].flatMap((value) => (value ? [value.trim().toLowerCase()] : [])),
);

const rateLimit = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 120);

let windowStart = Date.now();
let requests = 0;

export const readiness = async () => {
  const [provenance] = await Promise.all([
    readFile(new URL("../dist/provenance.json", import.meta.url), "utf-8").then(JSON.parse),
    access(new URL("../dist/reader-1.0.0.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.1.html", import.meta.url)),
    access(new URL("../dist/format-worker.js", import.meta.url)),
  ]);

  return {
    ready: true,
    serviceVersion: SERVICE_VERSION,
    formatterVersion: FORMATTER_VERSION,
    toolSchemaVersion: 1,
    sourceRevision: provenance.sourceRevision,
    deploymentId: provenance.deploymentId,
    resourceDigest: provenance.ui?.sha256,
    serviceDigest: provenance.serviceDigest,
  };
};

const send = (
  res: ServerResponse,
  status: number,
  body: { error: string },
  headers: Record<string, string> = {},
) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    ...headers,
  });
  res.end(payload);
};

const productionHostAllowed = (host: string) =>
  process.env.NODE_ENV !== "production" || allowedHosts.has(host);

const admitted = (req: IncomingMessage, res: ServerResponse): boolean => {
  const encoding = req.headers["content-encoding"];

  if (encoding && encoding !== "identity") {
    send(res, 415, { error: "Unsupported content encoding." });

    return false;
  }

  const { origin } = req.headers;

  if (origin && !allowedOrigins.has(origin)) {
    send(res, 403, { error: "Origin is not allowed." });

    return false;
  }

  const [host = ""] = (req.headers.host ?? "").toLowerCase().split(":");

  if (!productionHostAllowed(host)) {
    send(res, 403, { error: "Host is not allowed." });

    return false;
  }

  return withinRateLimit(res);
};

const withinRateLimit = (res: ServerResponse) => {
  const now = Date.now();

  if (now - windowStart >= 60_000) {
    windowStart = now;
    requests = 0;
  }

  requests += 1;

  if (requests > rateLimit) {
    send(res, 429, { error: "Service rate limit reached." }, { "retry-after": "60" });

    return false;
  }

  return true;
};

export const handleMcpRequest = async (req: IncomingMessage, res: ServerResponse) => {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    send(res, 405, { error: "Method not allowed." });

    return;
  }

  if (!admitted(req, res)) {
    return;
  }

  try {
    const server = buildMcpServer();

    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_HTTP_BYTES,
    });

    await server.connect(transport);
    res.once("close", () => {
      void transport.close();
      void server.close();
    });
    await transport.handleRequest(req, res);
  } catch {
    if (!res.headersSent) {
      send(res, 503, { error: "Reader service unavailable." });
    }
  }
};
