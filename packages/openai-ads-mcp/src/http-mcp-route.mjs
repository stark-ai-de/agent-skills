import { readBoundedBody, withinDepth } from "./http-body.mjs";
import { acquireLease } from "./http-budget.mjs";
import { MCP_REQUEST_BYTES } from "./http-limits.mjs";
import { textResponse } from "./http-utils.mjs";

const validateRequest = (request) => {
  if (request.method !== "POST") {
    return textResponse("Method not allowed.", 405, { allow: "POST, OPTIONS" });
  }

  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return textResponse("MCP requests require application/json.", 415);
  }

  return null;
};

const dispatchMessage = async (request, context, { auth, mcp, principal }) => {
  context.budget.signal.throwIfAborted();

  const body = await readBoundedBody(request, MCP_REQUEST_BYTES);
  let parsedBody;

  try {
    parsedBody = JSON.parse(body);
  } catch {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32_700, message: "Parse error" } },
      { status: 400 },
    );
  }

  if (!withinDepth(parsedBody)) {
    return textResponse("Request nesting exceeds the allowed depth.", 400);
  }

  context.budget.signal.throwIfAborted();
  context.principal = principal;
  context.authenticate = (beforeUnlock) => auth.authenticate(request, beforeUnlock);

  return mcp.fetch(request, { parsedBody });
};

export const routeMcp = async (request, url, context, { auth, config, mcp, store }) => {
  if (url.search) {
    return textResponse("MCP query parameters are not supported.", 400);
  }

  const principal = await auth.authenticate(request);

  context.budget.signal.throwIfAborted();

  if (!principal) {
    return textResponse("Connect your Ads account to use this service.", 401, {
      "www-authenticate": `Bearer resource_metadata="${config.publicOrigin}/.well-known/oauth-protected-resource/mcp", scope="ads:read", error="invalid_token"`,
    });
  }

  const invalid = validateRequest(request);

  if (invalid) {
    return invalid;
  }

  const release = await acquireLease(store, "mcp-request", principal.grantId);

  if (!release) {
    return textResponse("Too many simultaneous requests.", 429, { "retry-after": "1" });
  }

  context.release = release;

  try {
    return await dispatchMessage(request, context, { auth, mcp, principal });
  } catch (error) {
    await release();
    throw error;
  }
};
