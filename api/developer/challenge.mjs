const ORIGIN = "https://skills-mcp.stark-ai.de";

export default {
  fetch(request) {
    const challenge = process.env.DEVELOPER_OPENAI_APPS_CHALLENGE;
    const headers = { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" };

    if (new URL(request.url).origin !== ORIGIN || !challenge || !/^[!-~]+$/u.test(challenge)) {
      return new Response(null, { status: 404, headers });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { ...headers, allow: "GET, HEAD" } });
    }

    return new Response(request.method === "HEAD" ? null : challenge, { headers });
  },
};
