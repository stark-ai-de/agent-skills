import assert from "node:assert/strict";
import test from "node:test";
import { renderSafeMarkdown } from "../src/reader/render.ts";

test("escapes HTML, blocks unsafe links and renders images as inert alt text", () => {
  const html = renderSafeMarkdown(
    `<script>alert(1)</script> [go](${"java"}script:alert(2)) ![beacon](https://evil.test/pixel)`,
  );

  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes(`${"java"}script:`), false);
  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("https://evil.test"), false);
  assert.match(html, /beacon/u);
});
