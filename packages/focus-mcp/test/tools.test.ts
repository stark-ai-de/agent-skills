import assert from "node:assert/strict";
import test from "node:test";
import { createToolHandler } from "../src/tools.ts";

const formatter = (
  markdown: string,
  options: { enabled: boolean; prefixRatio: number; minWordLength: number },
) =>
  Promise.resolve(
    options.enabled
      ? { markdown: `**${markdown}**`, changed: markdown.length > 0 }
      : { markdown, changed: false, skippedReason: "disabled" as const },
  );

test("returns formatted Markdown once with consistent success metadata", async () => {
  const result = await createToolHandler(formatter)({ markdown: "hello" });
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.ok, true);
  assert.equal(result.structuredContent.markdown, "**hello**");
  assert.equal(JSON.stringify(result.content).includes("**hello**"), false);
});

test("returns a structured handler error without echoing source", async () => {
  const source = "SECRET-SOURCE";

  const result = await createToolHandler(formatter)({
    markdown: source,
    options: { prefixRatio: 2 },
  });

  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent.error.code, "invalid-options");
  assert.equal(JSON.stringify(result).includes(source), false);
});

test("maps unexpected formatter contract failures to unavailable", async () => {
  const result = await createToolHandler(() =>
    Promise.resolve({
      markdown: "x",
      changed: false,
      skippedReason: "streaming",
    }),
  )({ markdown: "x" });

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "unavailable");
});

test("rejects output above two MiB", async () => {
  const result = await createToolHandler(() =>
    Promise.resolve({
      markdown: "x".repeat(2 * 1024 * 1024),
      changed: true,
    }),
  )({ markdown: "x" });

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "output-too-large");
});
