import { isIP } from "node:net";
import { securityHeaders } from "./http-utils.mjs";

const proxyHeaders = [
  "x-ads-client-address",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-vercel-forwarded-for",
  "x-real-ip",
];

const isDeploymentCron = (request, url, config, env) =>
  config.isVercel &&
  env.VERCEL_URL &&
  url.origin === `https://${env.VERCEL_URL}` &&
  request.method === "GET" &&
  url.pathname === "/internal/prune" &&
  !url.search;

const validRequestHost = (url, host, publicOrigin, deploymentCron) =>
  (url.origin === publicOrigin || deploymentCron) &&
  (!host || host.toLowerCase() === url.host.toLowerCase()) &&
  !url.pathname.startsWith("//");

export const trustedRequest = function trustedRequest(request, config, env) {
  const url = new URL(request.url);
  const host = request.headers.get("host");

  // Vercel schedules target the immutable production deployment URL, even when
  // OAuth uses a custom domain. Only its exact platform-owned host may reach
  // maintenance; the shared route still authenticates the cron bearer secret.
  const deploymentCron = isDeploymentCron(request, url, config, env);

  if (!validRequestHost(url, host, config.publicOrigin, deploymentCron)) {
    return null;
  }
  // This header is set by Vercel's edge, unlike caller-selected proxy headers.
  // Never use it in the native adapter or derive an OAuth origin from a header.

  const forwarded = config.isVercel ? request.headers.get("x-vercel-forwarded-for") : null;
  const address = forwarded && isIP(forwarded) ? forwarded : "unknown";
  const headers = new Headers(request.headers);

  for (const name of proxyHeaders) {
    headers.delete(name);
  }

  headers.set("x-ads-client-address", address);

  if (deploymentCron) {
    headers.set("host", new URL(config.publicOrigin).host);

    return new Request(new URL(url.pathname, config.publicOrigin), {
      method: request.method,
      headers,
      signal: request.signal,
    });
  }

  return new Request(request, { headers });
};

const observedOAuthPaths = new Set([
  "/oauth/authorize",
  "/oauth/token",
  "/oauth/revoke",
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/mcp",
]);

const observedOAuthErrors = new Set([
  "invalid_request",
  "invalid_client",
  "invalid_grant",
  "invalid_target",
  "unsupported_grant_type",
]);

const originClass = (origin, config) => {
  if (!origin) {
    return "absent";
  }

  if (origin === "null") {
    return "opaque";
  }

  return config?.allowedOrigins.includes(origin) ? "allowed" : "denied";
};

export const oauthObservation = function oauthObservation(request, response, config) {
  const route = new URL(request.url).pathname;

  if (!observedOAuthPaths.has(route)) {
    return null;
  }

  const origin = request.headers.get("origin");
  const method = ["GET", "POST", "OPTIONS"].includes(request.method) ? request.method : "other";
  const error = response.headers.get("x-ads-oauth-error");

  const observation = {
    event: "ads.oauth.request",
    route,
    method,
    status: response.status,
    originClass: originClass(origin, config),
  };

  if (observedOAuthErrors.has(error)) {
    observation.error = error;
  }

  return observation;
};

export const secureResponse = (response) => {
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(securityHeaders)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }

  for (const name of ["cache-control", "cdn-cache-control", "vercel-cdn-cache-control"]) {
    headers.set(name, "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
