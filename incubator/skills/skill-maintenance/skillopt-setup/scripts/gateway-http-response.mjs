import { isString } from "./gateway-config-values.mjs";

export const sendJson = function sendJson(res, status, body, headers = {}) {
  if (res.destroyed || res.writableEnded) {
    return;
  }

  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
};

export const completionResponse = function completionResponse(config, id, model, result) {
  const body = {
    id,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: result.text },
        finish_reason: "stop",
      },
    ],
  };

  if (config.codex.include_usage && result.usage) {
    body.usage = result.usage;
  }

  return body;
};

const completionChunk = function completionChunk(id, model, delta, finishReason = null) {
  return {
    id,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  };
};

const writeSse = function writeSse(res, payload) {
  res.write(`data: ${isString(payload) ? payload : JSON.stringify(payload)}\n\n`);
};

export const handleStream = async function handleStream(context) {
  const {
    config,
    req,
    res,
    requestId,
    payload,
    invocation,
    prompt,
    signal,
    runCodex,
    GatewayError,
  } = context;

  const result = await runCodex(config, invocation, payload, { prompt, signal, GatewayError });

  if (req.destroyed) {
    return;
  }

  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  writeSse(res, completionChunk(requestId, payload.model, { role: "assistant" }));

  try {
    if (result.text) {
      writeSse(res, completionChunk(requestId, payload.model, { content: result.text }));
    }

    writeSse(res, completionChunk(requestId, payload.model, {}, "stop"));
    writeSse(res, "[DONE]");
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
};
