import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";
import { renderSafeMarkdown } from "../src/reader/render.ts";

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

test("Reader controls and hostile Markdown behave in a browser-like DOM", async () => {
  const template = await readFile(new URL("../src/reader/index.html", import.meta.url), "utf8");
  const dom = new JSDOM(template, { runScripts: "outside-only", url: "https://reader.invalid/" });
  const document = dom.window.document;
  const preview = document.querySelector<HTMLElement>("#preview")!;
  preview.innerHTML = renderSafeMarkdown(
    "<script>globalThis.pwned=1</script> [unsafe](javascript:alert(1)) ![beacon](https://evil.invalid/pixel)",
  );
  assert.equal((dom.window as unknown as { pwned?: number }).pwned, undefined);
  assert.equal(preview.querySelector("script, img, iframe, svg"), null);
  assert.equal(preview.querySelector('a[href^="javascript:"]'), null);
  assert.equal(document.querySelectorAll('input[name="view"]').length, 2);
  assert.equal((document.querySelector("#ratio") as HTMLInputElement).min, "0.1");
  assert.equal((document.querySelector("#ratio") as HTMLInputElement).max, "0.9");
  assert.equal((document.querySelector("#minimum") as HTMLInputElement).min, "2");
  assert.ok(document.querySelector("#copy-original"));
  assert.ok(document.querySelector("#copy-formatted"));
  dom.window.close();
});
