import assert from "node:assert/strict";
import test from "node:test";
import { openAiChallenge } from "../api/openai-challenge.ts";

test("serves only the configured OpenAI challenge text on the official host", async () => {
  const challenge = "fixture_OpenAI-123";
  const request = new Request("https://focus-mcp.stark-ai.de/.well-known/openai-apps-challenge");
  const response = openAiChallenge(request, challenge);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), challenge);
  assert.match(response.headers.get("content-type") ?? "", /^text\/plain/u);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(openAiChallenge(request, undefined).status, 404);
  assert.equal(openAiChallenge(request, "line\nbreak").status, 404);
  assert.equal(
    openAiChallenge(new Request("https://stark-ai-focus-mcp.vercel.app"), challenge).status,
    404,
  );
  assert.equal(openAiChallenge(new Request(request, { method: "POST" }), challenge).status, 405);
});
