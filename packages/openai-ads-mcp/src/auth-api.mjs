import { SCOPES } from "./auth-parameters.mjs";
import { json, methodError } from "./auth-http.mjs";

const authorizationServerMetadata = (origin) => ({
  issuer: origin,
  authorization_endpoint: `${origin}/oauth/authorize`,
  token_endpoint: `${origin}/oauth/token`,
  revocation_endpoint: `${origin}/oauth/revoke`,
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [...SCOPES],
  authorization_response_iss_parameter_supported: true,
});

const protectedResourceMetadata = (origin, resource) => ({
  resource,
  authorization_servers: [origin],
  scopes_supported: ["ads:read", "ads:write"],
  bearer_methods_supported: ["header"],
  resource_name: "Ads API by stark AI",
});

const metadataPaths = new Set([
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/mcp",
]);

const createHandler =
  ({ routes, origin, resource, blocked }) =>
  async (request) => {
    const url = new URL(request.url);
    const route = routes.get(url.pathname);

    if (!route && !metadataPaths.has(url.pathname)) {
      return null;
    }

    if (url.origin !== origin) {
      return blocked("The request origin does not match this connection service.", 400);
    }

    if (route) {
      return await route(request, url);
    }

    if (request.method !== "GET") {
      return methodError("GET");
    }

    return json(
      url.pathname === "/.well-known/oauth-authorization-server"
        ? authorizationServerMetadata(origin)
        : protectedResourceMetadata(origin, resource),
    );
  };

export const createAuthApi = function createAuthApi({
  authorization,
  blocked,
  connections,
  origin,
  resource,
  revoke,
  sessionFrom,
  store,
  token,
}) {
  const routes = new Map([
    ["/oauth/authorize", (request, url) => authorization(request, url)],
    ["/oauth/token", (request) => token(request)],
    ["/oauth/revoke", (request) => revoke(request)],
    ["/connections", (request) => connections(request)],
  ]);

  return {
    authorizationServerMetadata: () => authorizationServerMetadata(origin),
    protectedResourceMetadata: () => protectedResourceMetadata(origin, resource),
    async hasBrowserGrant(request, grantId) {
      const session = sessionFrom(request);

      return Boolean(session && (await store.hasBrowserGrant(session, grantId)));
    },
    async authenticate(request, beforeUnlock) {
      const authorizationHeader = request.headers.get("authorization") ?? "";

      const match = /^[Bb][Ee][Aa][Rr][Ee][Rr] (?<token>[A-Za-z0-9_-]{43})$/u.exec(
        authorizationHeader,
      );

      return match ? await store.authenticate({ token: match[1], resource }, beforeUnlock) : null;
    },
    handle: createHandler({ routes, origin, resource, blocked }),
  };
};
