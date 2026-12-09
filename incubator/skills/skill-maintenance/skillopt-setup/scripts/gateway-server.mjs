import { randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

import { requireAuth } from "./gateway-auth.mjs";
import { handleChatRequest } from "./gateway-chat-request.mjs";
import { sendJson } from "./gateway-http-response.mjs";
import { ProcessLimiter } from "./gateway-process-limiter.mjs";

const version = "0.1.0";

const openAiError = function openAiError(error, GatewayError) {
  const status = error instanceof GatewayError ? error.status : 500;

  return {
    status,
    body: {
      error: {
        message: error instanceof Error ? error.message : String(error),
        type: error instanceof GatewayError ? error.type : "server_error",
        param: error instanceof GatewayError ? error.param : null,
        code: error instanceof GatewayError ? error.code : "internal_error",
      },
    },
  };
};

const applyCors = function applyCors(config, req, res) {
  if (!config.server.cors?.enabled) {
    return;
  }

  const {origin} = req.headers;

  if (!origin) {
    return;
  }

  const allowed = config.server.cors.allowed_origins || [];

  if (allowed.includes("*") || allowed.includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "origin");
    res.setHeader("access-control-allow-headers", "authorization,content-type");
    res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  }
};

const commandLooksAvailable = function commandLooksAvailable(command) {
  if (command.includes(path.sep)) {
    return fs.existsSync(command);
  }

  const paths = (process.env.PATH || "").split(path.delimiter);

  const names =
    process.platform === "win32" ? [command, `${command}.exe`, `${command}.cmd`] : [command];

  return paths.some((dir) => names.some((name) => fs.existsSync(path.join(dir, name))));
};

const logRequest = function logRequest(config, event) {
  if (!config.features.request_logging) {
    return;
  }

  console.error(JSON.stringify({ event: "codex_gateway_request", ...event }));
};

const matchesRoute = function matchesRoute(req, url, method, paths) {
  return req.method === method && paths.includes(url.pathname);
};

const routeRequest = async function routeRequest(config, req, res, context) {
  const { GatewayError, limiter, signal, requestId, started, safeSandboxes, contentToText, validateChatPayload } = context;
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  applyCors(config, req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();

    return;
  }

  if (matchesRoute(req, url, "GET", ["/healthz", "/v1/healthz"])) {
    sendJson(res, 200, { status: "ok", codex_available: commandLooksAvailable(config.codex.binary), version });

    return;
  }

  if (matchesRoute(req, url, "GET", ["/v1/models"])) {
    requireAuth(config, req, GatewayError);
    sendJson(res, 200, {
      object: "list",
      data: Object.keys(config.models).map((id) => ({ id, object: "model", created: 0, owned_by: "local" })),
    });

    return;
  }

  if (matchesRoute(req, url, "POST", ["/v1/chat/completions"])) {
    await handleChatRequest(config, req, res, {
      GatewayError, safeSandboxes, contentToText, validateChatPayload, limiter,
      requestId, signal, started, logRequest,
    });

    return;
  }

  sendJson(res, 404, {
    error: { message: `No route for ${req.method} ${url.pathname}`, type: "invalid_request_error", param: null, code: "not_found" },
  });
};

const handleRequest = async function handleRequest(config, req, res, context) {
  const started = Date.now();
  const requestId = `chatcmpl-local-${randomUUID()}`;
  const abortController = new AbortController();

  req.on("aborted", () => abortController.abort());
  res.on("close", () => {
    if (!res.writableEnded) {abortController.abort();}
  });

  try {
    await routeRequest(config, req, res, { ...context, started, requestId, signal: abortController.signal });
  } catch (error) {
    const { status, body } = openAiError(error, context.GatewayError);

    if (status !== 499) {sendJson(res, status, body);}
  }
};

export const createServer = function createServer(config, context) {
  const limiter = new ProcessLimiter(config.codex.max_concurrent_processes, config.codex.max_queue_length, context.GatewayError);

  return http.createServer((req, res) => handleRequest(config, req, res, { ...context, limiter }));
};
