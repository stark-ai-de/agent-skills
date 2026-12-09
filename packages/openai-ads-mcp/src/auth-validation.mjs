import { timingSafeEqual } from "node:crypto";
import { MAX_FORM_BYTES, parseScopes, uniqueParameters } from "./auth-parameters.mjs";
import { tokenDigest } from "./store.mjs";

const same = function same(a, b) {
  const left = Buffer.from(a ?? "");
  const right = Buffer.from(b ?? "");

  return left.length === right.length && timingSafeEqual(left, right);
};

const validState = function validState(state) {
  return (
    Boolean(state) &&
    state.length <= 2048 &&
    ![...state].some(
      (character) => character.codePointAt(0) < 32 || character.codePointAt(0) === 127,
    )
  );
};

const validClientRequest = function validClientRequest(params, context) {
  const { clients, resource, tokenPattern } = context;

  return Boolean(
    clients.get(params.client_id)?.has(params.redirect_uri) &&
    params.response_type === "code" &&
    params.resource === resource &&
    params.code_challenge_method === "S256" &&
    tokenPattern.test(params.code_challenge ?? ""),
  );
};

const validAuthorizationRequest = function validAuthorizationRequest(params, scopes, context) {
  return Boolean(
    validClientRequest(params, context) &&
    validState(params.state) &&
    scopes &&
    !params.request &&
    !params.request_uri &&
    (!params.response_mode || params.response_mode === "query"),
  );
};

const validFlowRequest = function validFlowRequest(request, parameters, session, context) {
  return (
    request.headers.get("origin") === context.origin &&
    Boolean(session) &&
    context.tokenPattern.test(parameters.flow ?? "") &&
    context.tokenPattern.test(parameters.csrf ?? "")
  );
};

export const authorizationInput = function authorizationInput(url, context) {
  if (url.search.length > MAX_FORM_BYTES) {
    return null;
  }

  let params;

  try {
    params = uniqueParameters(url.searchParams);
  } catch {
    return null;
  }

  const scopes = parseScopes(params.scope);

  if (!validAuthorizationRequest(params, scopes, context)) {
    return null;
  }

  return {
    clientId: params.client_id,
    redirectUri: params.redirect_uri,
    state: params.state,
    resource: context.resource,
    scopes,
    codeChallenge: params.code_challenge,
  };
};

export const checkedFlow = async function checkedFlow(request, parameters, session, context) {
  const { store } = context;

  if (!validFlowRequest(request, parameters, session, context)) {
    return null;
  }

  const flow = await store.getFlow(parameters.flow);

  if (!flow || !same(flow.sessionHash, tokenDigest(session)) || !same(flow.csrf, parameters.csrf)) {
    return null;
  }

  return flow;
};
