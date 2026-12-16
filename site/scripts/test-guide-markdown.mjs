import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { renderGuideMarkdown } from "../src/lib/guide-markdown.mjs";
import { rebaseCatalogLink } from "../src/lib/product-routes.mjs";

const guidePath = "plugin-sources/example/docs/guide.md";

const markdown = `# Title

## Install

[Same](#step) [Other](other.md#next) [Support](https://stark-ai-de.github.io/agent-skills/support/#focus) [Reference][key]

### Step

\`javascript: literal\`

\`\`\`text
[raw](#step)
\`\`\`

![Asset](../assets/icon.png)

### Step

[Outside](#updates)

## Updates

[key]: https://example.org/reference
`;

const base = "/agent-skills-preview/pr-999999/";
const routes = new Set(["/support/", "/plugins/example/guide/", "/docs/other/"]);

const config = {
  guidePath,
  sectionId: "install",
  idPrefix: "codex-example",
  guideRoutes: new Map([
    [guidePath, "/plugins/example/guide/"],
    ["plugin-sources/example/docs/other.md", "/docs/other/"],
  ]),
  siteRoute: (href) => rebaseCatalogLink(href, base.slice(0, -1), routes),
  repoLink: (file) => `https://github.com/example/repo/blob/test/${file}`,
  assetLink: (file) => `https://raw.githubusercontent.com/example/repo/test/${file}`,
};

assert.equal(config.siteRoute("/agent-skills/support/?a=b#focus"), `${base}support/?a=b#focus`);

for (const target of [
  "https://stark-ai-de.github.io/agent-skills/public-manual.pdf",
  "/unrelated/",
  `${base}support/#focus`,
]) {
  assert.equal(config.siteRoute(target), target);
}

const html = renderGuideMarkdown(markdown, config);

for (const expected of [
  'id="codex-example-install"',
  'id="codex-example-step-1"',
  'href="#codex-example-step"',
  `href="${base}docs/other/#next"`,
  `href="${base}plugins/example/guide/#updates"`,
  `href="${base}support/#focus"`,
  'href="https://example.org/reference"',
  'src="https://raw.githubusercontent.com/example/repo/test/plugin-sources/example/assets/icon.png"',
  "<code>javascript: literal</code>",
  "[raw](#step)",
]) {
  assert.ok(html.includes(expected), expected);
}

assert.doesNotMatch(html, /<h1|id="updates"/u);

assert.throws(
  () => renderGuideMarkdown(markdown, { ...config, sectionId: "unknown" }),
  /does not exist/u,
);

const root = path.resolve(import.meta.dirname, "../..");

for (const name of ["stark-ai-focus", "stark-ai-ads"]) {
  const document = path.join(root, "docs/listing/openai", `${name}.md`);
  const parser = new Marked();
  const tokens = parser.lexer(readFileSync(document, "utf-8"));
  let guideLinks = 0;

  void parser.walkTokens(tokens, (token) => {
    if (token.type !== "link" || !token.href.includes("plugin-sources/")) {
      return;
    }

    const [target] = token.href.split("#");
    const resolved = path.resolve(path.dirname(document), target);
    assert.ok(existsSync(resolved), `${name}: missing linked plugin source ${token.href}`);

    if (resolved === path.join(root, "plugin-sources", name, "docs/guide.md")) {
      guideLinks += 1;
    }
  });

  assert.ok(guideLinks > 0, `${name}: listing must link to its canonical user guide`);
}
