import { readForm } from "./auth-form.mjs";
import { json, methodError, oauthError, responseHeaders } from "./auth-http.mjs";
import { parseScopes } from "./auth-parameters.mjs";

const publicClient = function publicClient(request, input, clients) {
  return (
    clients.has(input.client_id) &&
    input.client_secret === undefined &&
    !request.headers.has("authorization")
  );
};

const exchangeCode = async function exchangeCode(input, context) {
  const { clients, resource, store, tokenPattern } = context;

  if (
    !tokenPattern.test(input.code ?? "") ||
    !clients.get(input.client_id).has(input.redirect_uri) ||
    !input.code_verifier
  ) {
    return {
      response: oauthError("invalid_grant", "The authorization code or PKCE proof is invalid."),
    };
  }

  const result = await store.exchangeCode({
    code: input.code,
    clientId: input.client_id,
    redirectUri: input.redirect_uri,
    resource,
    codeVerifier: input.code_verifier,
  });

  return { result };
};

const exchangeRefresh = async function exchangeRefresh(input, context) {
  const { resource, store, tokenPattern } = context;
  const scopes = input.scope === undefined ? undefined : parseScopes(input.scope);

  if (!tokenPattern.test(input.refresh_token ?? "") || scopes === null) {
    return {
      response: oauthError("invalid_grant", "The refresh token or requested scope is invalid."),
    };
  }

  const result = await store.refresh({
    refreshToken: input.refresh_token,
    clientId: input.client_id,
    resource,
    scopes,
  });

  return { result };
};

const exchangeGrant = async function exchangeGrant(input, context) {
  if (input.grant_type === "authorization_code") {
    return exchangeCode(input, context);
  }

  if (input.grant_type === "refresh_token") {
    return exchangeRefresh(input, context);
  }

  return {
    response: oauthError(
      "unsupported_grant_type",
      "Only authorization_code and refresh_token grants are supported.",
    ),
  };
};

const allowTokenRequest = async function allowTokenRequest(request, { allow, store }) {
  return (
    (await allow(request, "token", 240)) && (await store.allowRate("token:global", 2000, 60_000))
  );
};

const validateTokenClient = async function validateTokenClient(request, input, context) {
  const { allow, clients, resource, tooMany } = context;

  if (!publicClient(request, input, clients)) {
    return oauthError("invalid_client", "Use a registered public client and PKCE.", 401);
  }

  if (!(await allow(request, "token-client", 120, input.client_id))) {
    return tooMany();
  }

  if (input.resource !== resource) {
    return oauthError("invalid_target", "The requested resource is not this MCP server.");
  }
};

export const handleToken = async function handleToken(request, context) {
  const { tooMany } = context;

  if (request.method !== "POST") {
    return methodError("POST");
  }

  if (!(await allowTokenRequest(request, context))) {
    return tooMany();
  }

  const { parameters: input, response } = await readForm(request);

  if (response) {
    return response;
  }

  const clientError = await validateTokenClient(request, input, context);

  if (clientError) {
    return clientError;
  }

  const grant = await exchangeGrant(input, context);

  if (grant.response) {
    return grant.response;
  }

  return grant.result
    ? json(grant.result)
    : oauthError(
        "invalid_grant",
        "The grant has expired, was already used, or could not be verified.",
      );
};

export const handleRevoke = async function handleRevoke(request, context) {
  const { allow, clients, store, tooMany, tokenPattern } = context;

  if (request.method !== "POST") {
    return methodError("POST");
  }

  if (!(await allow(request, "revoke", 120))) {
    return tooMany();
  }

  const { parameters: input, response } = await readForm(request);

  if (response) {
    return response;
  }

  if (!publicClient(request, input, clients)) {
    return oauthError("invalid_client", "Use a registered public client.", 401);
  }

  if (tokenPattern.test(input.token ?? "")) {
    await store.revoke({ token: input.token, clientId: input.client_id });
  }

  return new Response(null, { status: 200, headers: responseHeaders });
};
