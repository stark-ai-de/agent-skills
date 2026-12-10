import { createAuthApi } from "./auth-api.mjs";
import { createBrowserSupport } from "./auth-browser.mjs";
import { authorizationInput, checkedFlow } from "./auth-validation.mjs";
import { handleAuthorization } from "./auth-authorization.mjs";
import { handleConnections } from "./auth-connections.mjs";
import { handleRevoke, handleToken } from "./auth-token-endpoints.mjs";
import { validateOAuthConfig } from "./auth-config.mjs";
import { responseHeaders } from "./auth-http.mjs";
import { randomBytes } from "node:crypto";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u;
const KEY_PATTERN = /^[\u0021-\u007E]{16,4096}$/u;
const randomToken = () => randomBytes(32).toString("base64url");

const address = (request) =>
  (request.headers.get("x-ads-client-address") ?? "local-test").slice(0, 128);

const tooMany = () =>
  new Response("Too many connection attempts. Try again later.", {
    status: 429,
    headers: { ...responseHeaders, "retry-after": "60" },
  });

/** Fixed public-client OAuth with PKCE and explicit Ads-key/account consent. */
export const createAuth = function createAuth({ config, store, verifyAdsKey }) {
  const { origin, resource, secure, clients } = validateOAuthConfig(config);

  const browser = createBrowserSupport({
    clients,
    origin,
    randomToken,
    secure,
    store,
    tokenPattern: TOKEN_PATTERN,
  });
  const { blocked, cookie, managementPage, pageOptions, redirect, sessionFrom } = browser;

  const allow = async (request, category, limit, extra = "") =>
    await store.allowRate(`${category}:${address(request)}:${extra}`, limit, 60_000);

  const validationContext = { clients, origin, resource, store, tokenPattern: TOKEN_PATTERN };

  const checked = (request, parameters, session) =>
    checkedFlow(request, parameters, session, validationContext);

  const common = { allow, randomToken, store, tooMany, blocked, sessionFrom, checkedFlow: checked };

  const authorizationContext = {
    ...common,
    authorizationInput: (url) => authorizationInput(url, validationContext),
    cookie,
    keyPattern: KEY_PATTERN,
    pageOptions,
    redirect,
    verifyAdsKey,
  };

  const tokenContext = { allow, clients, resource, store, tooMany, tokenPattern: TOKEN_PATTERN };

  const connectionsContext = {
    ...common,
    keyPattern: KEY_PATTERN,
    managementPage,
    tokenPattern: TOKEN_PATTERN,
  };

  return createAuthApi({
    authorization: (request, url) => handleAuthorization(request, url, authorizationContext),
    blocked,
    connections: (request) => handleConnections(request, connectionsContext),
    origin,
    resource,
    revoke: (request) => handleRevoke(request, tokenContext),
    sessionFrom,
    store,
    token: (request) => handleToken(request, tokenContext),
  });
};
