import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canSkipStructuralReparse } from "../dist/core/markdown-fast-path.js";
import { collectSourceEdits, parser } from "../dist/core/markdown-ast.js";
import { applyEdits, isStructurallySafe } from "../dist/core/markdown-safety.js";
import { DEFAULT_BIONIC_OPTIONS, MAX_MARKDOWN_BYTES, transformMarkdown } from "../dist/index.js";

const complete = { isStreaming: false };

const fixture = (name, kind) =>
  readFile(new URL(`fixtures/markdown/${name}.${kind}.md`, import.meta.url), "utf-8");

test("golden default transform", async () => {
  const input = await fixture("basic", "input");
  const expected = await fixture("basic", "expected");
  assert.deepEqual(transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete), {
    markdown: expected,
    changed: true,
  });
});

test("short words remain plain and disabled input is byte-identical", () => {
  assert.equal(
    transformMarkdown("A to us reading", DEFAULT_BIONIC_OPTIONS, complete).markdown,
    "A to us **read**ing",
  );
  const input = "line one\r\nline two";
  assert.deepEqual(
    transformMarkdown(input, { ...DEFAULT_BIONIC_OPTIONS, enabled: false }, complete),
    {
      markdown: input,
      changed: false,
      skippedReason: "disabled",
    },
  );
});

test("preserves Markdown and technical boundaries", async () => {
  const input = await readFile(
    new URL("fixtures/markdown/preservation.input.fixture", import.meta.url),
    "utf-8",
  );

  const expected = await readFile(
    new URL("fixtures/markdown/preservation.expected.fixture", import.meta.url),
    "utf-8",
  );

  assert.equal(transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete).markdown, expected);
});

test("preserves combining graphemes, emoji, flags, escapes and entities", () => {
  const input = "Cafe\u0301 reading 👩‍💻 🇩🇪";
  const output = transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete).markdown;
  assert.match(output, /\*\*Ca\*\*fé/u);
  assert.match(output, /👩‍💻 🇩🇪/u);
  const encoded = "escaped\\*word &amp; focus";
  assert.equal(transformMarkdown(encoded, DEFAULT_BIONIC_OPTIONS, complete).markdown, encoded);
});

test("repeated application does not format a generated suffix", () => {
  const once = transformMarkdown("Reading", DEFAULT_BIONIC_OPTIONS, complete);
  assert.equal(once.markdown, "**Read**ing");
  assert.deepEqual(transformMarkdown(once.markdown, DEFAULT_BIONIC_OPTIONS, complete), {
    markdown: once.markdown,
    changed: false,
  });
  assert.equal(transformMarkdown("Re**ad**ing", DEFAULT_BIONIC_OPTIONS, complete).changed, false);
});

test("protects blocks containing inline HTML, raw math and formatted subtrees", () => {
  assert.equal(
    transformMarkdown("Reading <span>focus</span> calmly", DEFAULT_BIONIC_OPTIONS, complete)
      .changed,
    false,
  );
  assert.equal(
    transformMarkdown("Reading \\(x + y\\) focus", DEFAULT_BIONIC_OPTIONS, complete).skippedReason,
    "unsafe-markdown",
  );
  assert.equal(
    transformMarkdown("*Reading focus* and ~~calm attention~~", DEFAULT_BIONIC_OPTIONS, complete)
      .markdown,
    "*Reading focus* **an**d ~~calm attention~~",
  );
});

test("preserves frontmatter, definitions, autolinks, indented code and images", () => {
  const cases = [
    "---\ntitle: Reading focus\n---\n\nReading focus",
    '+++\ntitle = "Reading focus"\n+++\n\nReading focus',
    '[ref]: https://example.com "Reading focus"\n\n[Reading focus][ref]',
    "<https://example.com/reading-focus> <dev@example.com>",
    "    Reading focus in code\n",
    '![Reading focus](image.png "Reading focus")',
  ];

  for (const input of cases) {
    const result = transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete).markdown;

    if (input.includes("\n\nReading focus")) {
      assert.equal(
        result.slice(0, result.lastIndexOf("\n\n") + 2),
        input.slice(0, input.lastIndexOf("\n\n") + 2),
      );
      assert.match(result, /\*\*Read\*\*ing \*\*foc\*\*us$/u);
    } else {
      assert.equal(result, input);
    }
  }
});

test("preserves unresolved references and unsafe delimiter interactions conservatively", () => {
  for (const input of ["[Reading focus][missing]", "Reading * focus", "Reading __ focus"]) {
    const result = transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete);
    assert.ok(result.markdown === input || result.skippedReason === "unsafe-markdown");
  }
});

test("every streaming prefix is byte-identical", () => {
  const cases = [
    "Reading focus ```ts\nconst x = 1;\n```",
    "Reading `inline code` focus",
    "[Reading focus](https://example.com)",
    "[Reading][ref]\n\n[ref]: https://example.com",
    "Reading $x + y$ focus",
  ];

  for (const input of cases) {
    for (let index = 0; index <= input.length; index += 1) {
      const prefix = input.slice(0, index);
      assert.deepEqual(transformMarkdown(prefix, DEFAULT_BIONIC_OPTIONS, { isStreaming: true }), {
        markdown: prefix,
        changed: false,
        skippedReason: "streaming",
      });
    }
  }

  assert.equal(transformMarkdown(cases[1], DEFAULT_BIONIC_OPTIONS, complete).changed, true);
});

test("rejects invalid options and over-limit UTF-8 input", () => {
  for (const options of [
    null,
    undefined,
    [],
    false,
    { enabled: true, prefixRatio: Number.NaN, minWordLength: 3 },
    { enabled: true, prefixRatio: 0.09, minWordLength: 3 },
    { enabled: true, prefixRatio: 0.91, minWordLength: 3 },
    { enabled: true, prefixRatio: 0.5, minWordLength: 1 },
    { enabled: true, prefixRatio: 0.5, minWordLength: 2.5 },
  ]) {
    assert.equal(transformMarkdown("Reading", options, complete).skippedReason, "invalid-options");
  }

  const large = "é".repeat(MAX_MARKDOWN_BYTES / 2 + 1);
  assert.deepEqual(transformMarkdown(large, DEFAULT_BIONIC_OPTIONS, complete), {
    markdown: large,
    changed: false,
    skippedReason: "size-limit",
  });
});

test("transformed output retains visible source text", () => {
  const input = "Übermäßig café reading 👨‍👩‍👧‍👦.";
  const output = transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, complete).markdown;
  assert.equal(output.replaceAll("**", ""), input);
});

test("large plain blocks bypass the candidate reparse only when lexical checks are sufficient", () => {
  const plain = "Reading focus and calm attention with deterministic rendering. ".repeat(500);
  const original = parser.parse(plain);
  const edits = collectSourceEdits(original, plain, DEFAULT_BIONIC_OPTIONS);
  assert.ok(edits.length > 1000);
  assert.equal(canSkipStructuralReparse(original, plain, edits), true);

  const { candidate, spans } = applyEdits(plain, edits);
  assert.equal(isStructurallySafe(original, parser.parse(candidate), spans), true);
  const result = transformMarkdown(plain, DEFAULT_BIONIC_OPTIONS, complete);
  assert.equal(result.markdown, candidate);

  for (const [input, expected] of [
    ["Reading focus with $math$ and calm attention.", false],
    ["Reading focus with ![image](https://example.test/a.png) and calm attention.", false],
    ["Reading focus with a_b and calm attention.", false],
    ["Reading focus with a*b and calm attention.", false],
    ["Reading focus with `code` and calm attention.", true],
    ["Reading focus with [a](https://example.test) and calm attention.", true],
  ]) {
    const tree = parser.parse(input);
    const inlineEdits = collectSourceEdits(tree, input, DEFAULT_BIONIC_OPTIONS);
    assert.equal(canSkipStructuralReparse(tree, input, inlineEdits), expected, input);
  }
});
