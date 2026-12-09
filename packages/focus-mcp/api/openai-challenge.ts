import type { IncomingMessage, ServerResponse } from "node:http";

const origin = "https://focus-mcp.stark-ai.de";
const headers = { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" };

export const openAiChallenge = (
  request: Request,
  token = process.env.OPENAI_APPS_CHALLENGE,
): Response => {
  if (new URL(request.url).origin !== origin || !token || !/^[!-~]+$/u.test(token)) {
    return new Response(null, { status: 404, headers });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...headers, allow: "GET, HEAD" } });
  }

  return new Response(request.method === "HEAD" ? null : token, { headers });
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestOrigin =
    req.headers.host === new URL(origin).host ? origin : "https://invalid.invalid";

  const result = openAiChallenge(new Request(requestOrigin, { method: req.method }));
  res.writeHead(result.status, Object.fromEntries(result.headers));
  res.end(await result.text());
}
