import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";
import { renderSafeMarkdown } from "../src/reader/render.ts";

test("Reader source is bilingual, keyboard-accessible and has explicit copy fallback", async () => {
  const [html, app, style, localization] = await Promise.all([
    readFile(new URL("../src/reader/index.html", import.meta.url), "utf-8"),
    readFile(new URL("../src/reader/app.ts", import.meta.url), "utf-8"),
    readFile(new URL("../src/reader/style.css", import.meta.url), "utf-8"),
    readFile(new URL("../src/reader/localization.ts", import.meta.url), "utf-8"),
  ]);

  assert.match(html, /aria-live="polite"/u);
  assert.match(html, /type="range"/u);
  assert.match(localization, /Fokus-Lesemodus/u);
  assert.match(app, /navigator\.clipboard/u);
  assert.match(app, /setTimeout\([^]*300/u);
  assert.match(style, /:focus-visible/u);
  assert.match(style, /@media \(max-width:/u);
  assert.doesNotMatch(app, /localStorage|indexedDB|fetch\(/iu);
});

test("Reader controls and hostile Markdown behave in a browser-like DOM", async () => {
  const template = await readFile(new URL("../src/reader/index.html", import.meta.url), "utf-8");
  const dom = new JSDOM(template, { runScripts: "outside-only", url: "https://reader.invalid/" });
  const { document } = dom.window;
  const preview = document.querySelector<HTMLElement>("#preview");

  assert.ok(preview);
  preview.innerHTML = renderSafeMarkdown(
    "<script>globalThis.pwned=1</script> [unsafe](javascript:alert(1)) ![beacon](https://evil.invalid/pixel)",
  );
  assert.equal("pwned" in dom.window, false);
  assert.equal(preview.querySelector("script, img, iframe, svg"), null);
  assert.equal(preview.querySelector('a[href^="javascript:"]'), null);
  assert.equal(document.querySelectorAll('input[name="view"]').length, 2);
  const ratio = document.querySelector("#ratio");
  const minimum = document.querySelector("#minimum");

  assert.ok(ratio instanceof dom.window.HTMLInputElement);
  assert.ok(minimum instanceof dom.window.HTMLInputElement);
  assert.equal(ratio.min, "0.1");
  assert.equal(ratio.max, "0.9");
  assert.equal(minimum.min, "2");
  assert.ok(document.querySelector("#copy-original"));
  assert.ok(document.querySelector("#copy-formatted"));
  dom.window.close();
});
