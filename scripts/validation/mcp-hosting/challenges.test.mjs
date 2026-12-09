import assert from "node:assert/strict";
import test from "node:test";
import developerChallenge from "../../../api/developer/challenge.mjs";
import { openAiChallenge } from "../../../packages/focus-mcp/api/openai-challenge.ts";

test("product challenge values remain isolated and bound to their exact HTTPS origins", async () => {
  const names = [
    "FOCUS_OPENAI_APPS_CHALLENGE",
    "DEVELOPER_OPENAI_APPS_CHALLENGE",
    "OPENAI_APPS_CHALLENGE",
  ];

  const before = names.map((name) => process.env[name]);

  try {
    process.env.FOCUS_OPENAI_APPS_CHALLENGE = "focus_fixture";
    process.env.DEVELOPER_OPENAI_APPS_CHALLENGE = "developer_fixture";
    process.env.OPENAI_APPS_CHALLENGE = "legacy_fixture";

    await Promise.all(
      [
        ["https://focus-mcp.stark-ai.de", openAiChallenge, "focus_fixture"],
        ["https://skills-mcp.stark-ai.de", developerChallenge.fetch, "developer_fixture"],
      ].map(async ([origin, handler, expected]) => {
        const response = await handler(new Request(origin));
        assert.equal(await response.text(), expected);
        const head = await handler(new Request(origin, { method: "HEAD" }));
        assert.equal(await head.text(), "");
        const post = await handler(new Request(origin, { method: "POST" }));
        assert.equal(post.status, 405);

        const rejected = await Promise.all(
          [origin.replace("https:", "http:"), `${origin}:8443`, "https://preview.invalid"].map(
            (wrong) => handler(new Request(wrong)),
          ),
        );

        for (const result of rejected) {
          assert.equal(result.status, 404);
        }
      }),
    );
  } finally {
    for (const [index, name] of names.entries()) {
      if (before[index] === undefined) {
        Reflect.deleteProperty(process.env, name);
      } else {
        process.env[name] = before[index];
      }
    }
  }
});
