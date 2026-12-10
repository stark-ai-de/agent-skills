import { securityHeaders } from "./http-utils.mjs";

export const finishResponse = (response, request, config) => {
  const headers = new Headers(response.headers);

  for (const [key, value] of Object.entries(securityHeaders)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }

  headers.set("cache-control", "no-store");
  headers.set("cdn-cache-control", "no-store");
  headers.set("vercel-cdn-cache-control", "no-store");

  if (config.publicOrigin.startsWith("https:")) {
    headers.set("strict-transport-security", "max-age=31536000");
  }

  const origin = request.headers.get("origin");

  if (origin && config.allowedOrigins.includes(origin)) {
    headers.set("access-control-allow-origin", origin);

    if (!headers.has("vary")) {
      headers.set("vary", "Origin");
    }

    headers.set("access-control-expose-headers", "WWW-Authenticate, MCP-Protocol-Version");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
