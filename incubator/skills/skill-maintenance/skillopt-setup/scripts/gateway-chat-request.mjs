import { requireAuth } from "./gateway-auth.mjs";
import { runCodex } from "./gateway-codex-process.mjs";
import { completionResponse, handleStream, sendJson } from "./gateway-http-response.mjs";
import { resolveInvocation } from "./gateway-invocation.mjs";
import { readJsonBody } from "./gateway-json-body.mjs";
import { compilePrompt } from "./gateway-prompt.mjs";

export const handleChatRequest = async function handleChatRequest(config, req, res, context) {
  const { GatewayError, safeSandboxes, contentToText, validateChatPayload, limiter,
    requestId, signal, started, logRequest } = context;

  requireAuth(config, req, GatewayError);
  const payload = await readJsonBody(req, config.server.request_body_limit_bytes, GatewayError);
  validateChatPayload(config, payload);
  const invocation = resolveInvocation(config, payload, { GatewayError, safeSandboxes });
  const prompt = compilePrompt(config, payload, { contentToText, GatewayError });
  const release = await limiter.acquire(signal);

  try {
    if (payload.stream === true) {
      await handleStream({
        config, req, res, requestId, payload, invocation, prompt,
        signal, runCodex, GatewayError,
      });
    } else {
      const result = await runCodex(config, invocation, payload, {
        prompt, signal, GatewayError,
      });

      sendJson(res, 200, completionResponse(config, requestId, payload.model, result));
    }
  } finally {
    release();
    logRequest(config, {
      requestId,
      model: payload.model,
      workspace: invocation.workspaceName,
      stream: payload.stream === true,
      durationMs: Date.now() - started,
    });
  }
};
