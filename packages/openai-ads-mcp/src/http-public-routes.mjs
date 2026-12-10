import { createHash, timingSafeEqual } from "node:crypto";
import metadata from "../package.json" with { type: "json" };

import { textResponse } from "./http-utils.mjs";

const getOnly = (request, response) =>
  request.method === "GET"
    ? response()
    : textResponse("Method not allowed.", 405, { allow: "GET" });

const preflight = (request, pathname, origin) => {
  if (["/oauth/token", "/oauth/revoke"].includes(pathname)) {
    if (!origin || request.headers.get("access-control-request-method") !== "POST") {
      return textResponse("Unsupported OAuth preflight.", 400);
    }

    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "Content-Type",
        "access-control-max-age": "600",
        vary: "Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
      },
    });
  }

  if (pathname === "/mcp") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers":
          "Authorization, Content-Type, MCP-Protocol-Version, MCP-Session-Id, Mcp-Method, Mcp-Name",
        "access-control-max-age": "600",
      },
    });
  }

  return null;
};

const hash = (value) => createHash("sha256").update(value).digest();

const authorizedCron = (request, secret) => {
  if (!secret) {
    return false;
  }

  const supplied = request.headers.get("authorization") || "";

  return timingSafeEqual(hash(supplied), hash(`Bearer ${secret}`));
};

const prune = (request, url, { config, store }) => {
  if (url.search) {
    return textResponse("Prune query parameters are not supported.", 400);
  }

  if (!authorizedCron(request, config.cronSecret)) {
    return textResponse("Authorized maintenance access is required.", 401);
  }

  return getOnly(request, async () => {
    await store.prune();

    return Response.json({ ok: true });
  });
};

const publicRoutes = new Map([
  [
    "/health",
    (request) =>
      getOnly(request, () =>
        Response.json({
          status: "ok",
          service: "stark-ai-ads",
          version: metadata.version,
        }),
      ),
  ],
  ["/internal/prune", prune],
  [
    "/.well-known/openai-apps-challenge",
    (request, url, { config }) =>
      getOnly(request, () =>
        config.openaiAppsChallenge
          ? textResponse(config.openaiAppsChallenge)
          : textResponse("Domain challenge is not configured.", 404),
      ),
  ],
]);

export const routePublic = (request, url, context) => {
  const { config } = context;

  if (url.origin !== config.publicOrigin) {
    return textResponse("Invalid request origin.", 400);
  }

  const origin = request.headers.get("origin");

  if (origin && !config.allowedOrigins.includes(origin)) {
    return textResponse("Origin is not allowed.", 403);
  }

  if (request.method === "OPTIONS") {
    const response = preflight(request, url.pathname, origin);

    if (response) {
      return response;
    }
  }

  return publicRoutes.get(url.pathname)?.(request, url, context) ?? null;
};

export const serviceHome = (request) =>
  getOnly(request, () =>
    textResponse(
      "Ads API by stark AI\nConnect this service through your ChatGPT plugin to use the OpenAI Advertiser API. An Ads Manager Advertiser API key is required. Manage or disconnect access at /connections.\n",
    ),
  );
