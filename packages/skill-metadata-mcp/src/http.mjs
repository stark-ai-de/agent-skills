import { createMcpHandler } from "mcp-handler";
import { LIMITS, RULESETS, withinDepth } from "./core.mjs";
import { registerTools, SERVER_INFO } from "./tools.mjs";

const mcp = createMcpHandler(registerTools, {
  serverInfo: SERVER_INFO,
  verboseLogs: false,
  maxSubscriptions: 0,
});

const plain = (text, status = 200, extra = {}) =>
  new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...extra },
  });

const dispatchMcp = async (request) => {
  try {
    const response = await mcp(request);
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");

    return new Response(response.body, { status: response.status, headers });
  } catch {
    return plain("MCP request failed", 500);
  }
};

const readBody = async (stream) => {
  const chunks = [];
  let bytes = 0;

  for await (const chunk of stream ?? []) {
    bytes += chunk.byteLength;

    if (bytes > LIMITS.requestBytes) {
      return null;
    }

    chunks.push(chunk);
  }

  const body = new Uint8Array(bytes);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
};

const exceedsDepth = (body) => {
  try {
    return !withinDepth(JSON.parse(new TextDecoder().decode(body)));
  } catch {
    // Let the SDK produce the MCP parse error.
    return false;
  }
};

const handlePost = async (request) => {
  const encoding = request.headers.get("content-encoding");

  if (encoding !== null && encoding !== "identity") {
    return plain("Unsupported content encoding", 415);
  }

  if (Number(request.headers.get("content-length")) > LIMITS.requestBytes) {
    return plain("Request exceeds 128 KiB", 413);
  }

  let body;

  try {
    body = await readBody(request.body);
  } catch {
    return plain("Invalid request body", 400);
  }

  if (!body) {
    return plain("Request exceeds 128 KiB", 413);
  }

  if (exceedsDepth(body)) {
    return plain("Request exceeds nesting limit", 400);
  }

  return dispatchMcp(
    new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
      signal: request.signal,
    }),
  );
};

const health = (method) =>
  method === "GET"
    ? Response.json(
        { status: "ok", ...SERVER_INFO, rulesets: RULESETS },
        { headers: { "cache-control": "no-store" } },
      )
    : plain("Method not allowed", 405, { allow: "GET" });

const appsChallenge = (method) => {
  if (method !== "GET") {
    return plain("Method not allowed", 405, { allow: "GET" });
  }

  const challenge = process.env.OPENAI_APPS_CHALLENGE;

  return challenge ? plain(challenge) : plain("Challenge not configured", 404);
};

export const handler = async function handler(request) {
  switch (new URL(request.url).pathname) {
    case "/health": {
      return health(request.method);
    }

    case "/.well-known/openai-apps-challenge": {
      return appsChallenge(request.method);
    }

    case "/mcp": {
      return await (request.method === "POST" ? handlePost(request) : dispatchMcp(request));
    }

    default: {
      return plain("Not found", 404);
    }
  }
};
