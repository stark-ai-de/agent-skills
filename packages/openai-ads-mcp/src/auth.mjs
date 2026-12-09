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

  const { blocked, cookie, managementPage, pageOptions, redirect, sessionFrom } =
    createBrowserSupport({
      clients,
      origin,
      randomToken,
      secure,
      store,
      tokenPattern: TOKEN_PATTERN,
    });

  const allow = async (request, category, limit, extra = "") =>
    await store.allowRate(`${category}:${address(request)}:${extra}`, limit, 60_000);

  const validationContext = { clients, origin, resource, store, tokenPattern: TOKEN_PATTERN };

  const parseInput = (url) => authorizationInput(url, validationContext);

  const validateFlow = (request, parameters, session) =>
    checkedFlow(request, parameters, session, validationContext);

  const authorizationContext = {
    allow,
    authorizationInput: parseInput,
    blocked,
    checkedFlow: validateFlow,
    cookie,
    keyPattern: KEY_PATTERN,
    pageOptions,
    randomToken,
    redirect,
    sessionFrom,
    store,
    tooMany,
    verifyAdsKey,
  };

  const authorization = (request, url) => handleAuthorization(request, url, authorizationContext);

  const tokenContext = { allow, clients, resource, store, tooMany, tokenPattern: TOKEN_PATTERN };
  const token = (request) => handleToken(request, tokenContext);
  const revoke = (request) => handleRevoke(request, tokenContext);

  const connectionsContext = {
    allow,
    blocked,
    checkedFlow: validateFlow,
    keyPattern: KEY_PATTERN,
    managementPage,
    randomToken,
    sessionFrom,
    store,
    tokenPattern: TOKEN_PATTERN,
    tooMany,
  };

  const connections = (request) => handleConnections(request, connectionsContext);

  return createAuthApi({
    authorization,
    blocked,
    connections,
    origin,
    resource,
    revoke,
    sessionFrom,
    store,
    token,
  });
};
