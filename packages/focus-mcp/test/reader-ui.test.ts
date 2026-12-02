import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Reader source is bilingual, keyboard-accessible and has explicit copy fallback", async () => {
  const [html, app, style] = await Promise.all([
    readFile(new URL("../src/reader/index.html", import.meta.url), "utf8"),
    readFile(new URL("../src/reader/app.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/reader/style.css", import.meta.url), "utf8"),
  ]);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /type="range"/);
  assert.match(app, /Fokus-Lesemodus/);
  assert.match(app, /navigator\.clipboard/);
  assert.match(app, /setTimeout\([^]*300/);
  assert.match(style, /:focus-visible/);
  assert.match(style, /@media \(max-width:/);
  assert.doesNotMatch(app, /localStorage|indexedDB|fetch\(/i);
});
