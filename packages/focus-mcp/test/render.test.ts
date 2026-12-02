import assert from "node:assert/strict";
import test from "node:test";
import { renderSafeMarkdown } from "../src/reader/render.ts";
import { JSDOM } from "jsdom";

const { document } = new JSDOM("", { url: "https://reader.invalid/" }).window;

test("raw markup, unapproved URL schemes and images become inert content", () => {
  const view = renderSafeMarkdown(
    [
      "<aside>Literal markup</aside>",
      '<script type="application/json">{}</script>',
      "<svg><title>Diagram</title></svg>",
      "<style>p { color: inherit }</style>",
      '<iframe title="Literal frame"></iframe>',
      "[notes](notes:topic) [empty scheme](javascript:) ![cover](/image.png)",
    ].join("\n\n"),
    document,
    "de",
  );

  assert.equal(view.querySelector("aside, script, svg, style, iframe, a, img"), null);
  assert.ok(view.textContent.includes("<aside>Literal markup</aside>"));
  assert.ok(view.textContent.includes("notes"));
  assert.equal(
    view.querySelector('[role="img"]')?.getAttribute("aria-label"),
    "Bild ausgelassen: cover",
  );
});

test("renders exact literal code and inert inline and display math alongside GFM", () => {
  const markdown = [
    "## **Read**ing `<Label>` and `&lt;Label&gt;`",
    "",
    "- $x_1 + **y** + [a](https://example.test)$",
    "- \\(a * b * c\\)",
    "",
    "$$",
    "**a** + <Label>",
    "",
    "[b](https://example.test)",
    "$$",
    "",
    "| Heading |",
    "| --- |",
    "| [safe](https://example.test) |",
    "",
    "```md",
    "<Label> $x_1$ &amp;",
    "```",
  ].join("\n");

  const view = renderSafeMarkdown(markdown, document);
  assert.deepEqual(
    Array.from(view.querySelectorAll("h2 code"), (item) => item.textContent),
    ["<Label>", "&lt;Label&gt;"],
  );
  assert.equal(
    view.querySelector("pre:last-child code")?.textContent?.trimEnd(),
    "<Label> $x_1$ &amp;",
  );
  assert.equal(view.querySelector("h2 strong")?.textContent, "Read");
  assert.equal(view.querySelectorAll("a").length, 1);
  assert.equal(view.querySelector("td a")?.textContent, "safe");
  assert.equal(view.querySelector("li")?.textContent, "$x_1 + **y** + [a](https://example.test)$");
  assert.equal(view.querySelector("li:nth-child(2)")?.textContent, "\\(a * b * c\\)");
  assert.ok(view.textContent.includes("$$\n**a** + <Label>\n\n[b](https://example.test)\n$$"));
});

test("preserves prose entities, escaped dollars, code delimiters and link destinations", () => {
  const view = renderSafeMarkdown(
    "Costs \\$5 &amp; tax. **See $a*b*c$ here**. `cost $x$` [guide](https://example.test/a?x=1&amp;y=2)",
    document,
  );

  assert.ok(view.textContent.includes("Costs $5 & tax."));
  assert.equal(view.querySelector("strong code")?.textContent, "$a*b*c$");
  assert.equal(view.querySelectorAll("code")[1]?.textContent, "cost $x$");
  assert.equal(view.querySelector("a")?.getAttribute("href"), "https://example.test/a?x=1&y=2");
});

test("keeps multi-paragraph dollar fences with metadata and bracket display math inert", () => {
  const blocks = ["$$ label\n**x**\n\n[y](https://example.test)\n$$", "\\[a\n\n**b** \\]"];
  const view = renderSafeMarkdown(blocks.join("\n\n"), document);
  assert.deepEqual(
    Array.from(view.querySelectorAll("pre code"), (item) => item.textContent),
    blocks,
  );
  assert.equal(view.querySelector("a, strong"), null);
});
