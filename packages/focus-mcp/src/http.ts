import type { IncomingMessage, ServerResponse } from "node:http";
import { access, readFile } from "node:fs/promises";
import type { JSONRPCMessage } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  isJSONRPCRequest,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { ReaderContractError } from "./reader-errors.js";
import { reserveFormatting } from "./rate-budget.js";
import { MAX_HTTP_BYTES } from "./limits.js";
import { buildMcpServer } from "./mcp.js";
import { FORMATTER_VERSION, SERVICE_VERSION } from "./build-info.generated.js";
import { provenanceSchema } from "./provenance.js";

const isNonEmptyString = (value: string | undefined): value is string =>
  value !== undefined && value !== "";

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
  ].flatMap((value) => (isNonEmptyString(value) ? [value.trim().toLowerCase()] : [])),
);

interface ReadinessReport {
  ready: boolean;
  serviceVersion: string;
  formatterVersion: string;
  toolSchemaVersion: number;
  sourceRevision: string;
  deploymentId: string | undefined;
  lockDigest: string;
  sdk: { server: string; node: string; extApps: string };
  resourceUri: string;
  resourceDigest: string | undefined;
  serviceDigest: string | undefined;
}

export const readiness = async (): Promise<ReadinessReport> => {
  const [provenance] = await Promise.all([
    readFile(new URL("../dist/provenance.json", import.meta.url), "utf-8").then((content) =>
      provenanceSchema.parse(JSON.parse(content)),
    ),
    access(new URL("../dist/reader-1.0.0.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.1.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.2.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.3.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.4.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.5.html", import.meta.url)),
    access(new URL("../dist/reader-1.0.6.html", import.meta.url)),
    access(new URL("../dist/format-worker.js", import.meta.url)),
  ]);

  return {
    ready: true,
    serviceVersion: SERVICE_VERSION,
    formatterVersion: FORMATTER_VERSION,
    toolSchemaVersion: 1,
    sourceRevision: provenance.sourceRevision,
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
    lockDigest: provenance.lockDigest,
    sdk: provenance.sdk,
    resourceUri: provenance.ui.uri,
    resourceDigest: provenance.ui.sha256,
    serviceDigest: process.env.FOCUS_MCP_ARTIFACT_DIGEST,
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

  if (isNonEmptyString(encoding) && encoding !== "identity") {
    send(res, 415, { error: "Unsupported content encoding." });

    return false;
  }

  const { origin } = req.headers;

  if (isNonEmptyString(origin) && !allowedOrigins.has(origin)) {
    send(res, 403, { error: "Origin is not allowed." });

    return false;
  }

  const [host = ""] = (req.headers.host ?? "").toLowerCase().split(":");

  if (!productionHostAllowed(host)) {
    send(res, 403, { error: "Host is not allowed." });

    return false;
  }

  return true;
};

const serveMcp = async (request: Request): Promise<Response> => {
  // The SDK validates and dispatches each message. A mixed batch needs its individual results.
  let requests = 0;

  const transport = Object.assign(
    new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_HTTP_BYTES,
    }),
    {
      onmessage(message: JSONRPCMessage) {
        if (isJSONRPCRequest(message)) {
          requests += 1;
        }
      },
    },
  );

  let rejected = 0;
  let unavailable = false;
  let retryAfterMs = 0;

  const server = buildMcpServer(async (signal) => {
    try {
      await reserveFormatting(signal);
    } catch (error) {
      if (!signal.aborted && error instanceof ReaderContractError) {
        rejected += 1;
        unavailable ||= error.code === "unavailable";
        retryAfterMs = Math.max(retryAfterMs, error.retryAfterMs ?? 0);
      }

      throw error;
    }
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);

    if (!rejected || rejected !== requests) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");

    if (!unavailable) {
      headers.set("retry-after", String(Math.ceil(retryAfterMs / 1000)));
    }

    return new Response(response.body, { status: unavailable ? 503 : 429, headers });
  } finally {
    await server.close();
  }
};

const mcpHttp = toNodeHandler(
  {
    async fetch(request) {
      try {
        return await serveMcp(request);
      } catch {
        return Response.json(
          { error: "Reader service unavailable." },
          {
            status: 503,
            headers: { "cache-control": "no-store" },
          },
        );
      }
    },
  },
  { maxRequestBodySize: MAX_HTTP_BYTES },
);

const isPostRequest = (
  req: IncomingMessage,
): req is IncomingMessage & { method: "POST"; url: string } =>
  req.method === "POST" && typeof req.url === "string";

export const handleMcpRequest = async (
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> => {
  if (!isPostRequest(req)) {
    res.setHeader("allow", "POST");
    send(res, 405, { error: "Method not allowed." });

    return;
  }

  if (!admitted(req, res)) {
    return;
  }

  try {
    await mcpHttp(req, res);
  } catch {
    if (!res.headersSent) {
      send(res, 503, { error: "Reader service unavailable." });
    }
  }
};
