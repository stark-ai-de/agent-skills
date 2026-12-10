import { bullets } from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/eval-markdown.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";
import {
  deterministicRegexError,
  extractVisualAssertionLines,
} from "./visual-assertion-markdown.mjs";

const rejectedReferences = [
  [
    "markdown_image: gallery.md ignored.png",
    "Markdown image assertion accepted a fenced-code example",
  ],
  [
    "markdown_link: gallery.md ignored.svg",
    "Markdown link assertion accepted a fenced-code example",
  ],
  [
    "markdown_image: gallery.md inline-ignored.png",
    "Markdown image assertion accepted an inline-code example",
  ],
  [
    "markdown_link: gallery.md comment-ignored.svg",
    "Markdown link assertion accepted an HTML comment",
  ],
  [
    "markdown_image: gallery.md indented-ignored.png",
    "Markdown image assertion accepted an indented-code example",
  ],
  [
    "markdown_link: gallery.md indented-ignored.svg",
    "Markdown link assertion accepted an indented-code example",
  ],
  [
    "markdown_image: gallery.md long-fence-ignored.png",
    "Markdown image assertion accepted content inside a longer fence",
  ],
  [
    "markdown_link: gallery.md long-fence-ignored.svg",
    "Markdown link assertion accepted content inside a longer fence",
  ],
  [
    "markdown_image: gallery.md raw-html-ignored.png",
    "Markdown image assertion accepted a raw HTML block example",
  ],
  [
    "markdown_link: gallery.md raw-html-ignored.svg",
    "Markdown link assertion accepted a raw HTML block example",
  ],
  [
    "markdown_image: gallery.md missing-preview.png",
    "Markdown reference assertion accepted a missing local artifact",
  ],
  [
    "markdown_link: gallery.md missing-target.svg",
    "Markdown link assertion accepted a missing local artifact",
  ],
  [
    "markdown_image: gallery.md ../outside.png",
    "Markdown image assertion accepted a target outside the artifact root",
  ],
  [
    "markdown_link: gallery.md ../outside.svg",
    "Markdown link assertion accepted a target outside the artifact root",
  ],
];

const writeFixtures = (temp) => {
  fs.writeFileSync(
    path.join(temp, "gallery.md"),
    `# Comparison

![Technical light](comparison.technical.light.png)
[Technical SVG](comparison.technical.light.svg)
![Missing preview](missing-preview.png)
[Missing SVG](missing-target.svg)
![Outside preview](../outside.png)
[Outside SVG](../outside.svg)

\`![Not a real inline preview](inline-ignored.png)\`
<!-- [Not a real comment link](comment-ignored.svg) -->

\`\`\`markdown
![Not a real preview](ignored.png)
[Not a real link](ignored.svg)
\`\`\`

    ![Not a real indented preview](indented-ignored.png)
    [Not a real indented link](indented-ignored.svg)

~~~~markdown
![Not a real long-fence preview](long-fence-ignored.png)
~~~
[Not a real long-fence link](long-fence-ignored.svg)
~~~~

<div class="example">
![Not a real raw HTML preview](raw-html-ignored.png)
[Not a real raw HTML link](raw-html-ignored.svg)
</div>
`,
    "utf-8",
  );
  fs.writeFileSync(path.join(temp, "comparison.technical.light.png"), "png", "utf-8");
  fs.writeFileSync(path.join(temp, "comparison.technical.light.svg"), "svg", "utf-8");
};

export const runMarkdownReferenceRegression = (expectFailure) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-markdown-"));

  try {
    writeFixtures(temp);

    const artifacts = listArtifacts(temp);

    evaluateAssertion(
      parseAssertion("markdown_image: gallery.md comparison.technical.light.png"),
      artifacts,
    );
    evaluateAssertion(
      parseAssertion("markdown_link: gallery.md comparison.technical.light.svg"),
      artifacts,
    );

    for (const [assertion, message] of rejectedReferences) {
      expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);
    }

    expectFailure(
      () => parseAssertion("markdown_image: gallery.md"),
      "Markdown image assertion accepted a missing target",
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

export const validateSchemaParserRegressions = function validateSchemaParserRegressions() {
  const parsed = bullets("- regex: first\n  second\n- contains: third");

  if (parsed.length !== 2 || parsed[0] !== "regex: first second") {
    throw new Error("draw.io eval schema parser lost a multiline bullet continuation");
  }

  const visual = extractVisualAssertionLines(`## Visual Assertions

- drawio_valid: result.drawio
  min_pages=2 uncompressed=1
`);

  if (visual[0] !== "drawio_valid: result.drawio min_pages=2 uncompressed=1") {
    throw new Error("draw.io visual assertion parser lost a multiline bullet continuation");
  }

  if (!deterministicRegexError(String.raw`without.\*lookup`)) {
    throw new Error("draw.io eval schema accepted a suspicious escaped regex quantifier");
  }

  if (deterministicRegexError("without.*lookup")) {
    throw new Error("draw.io eval schema rejected a valid wildcard regex quantifier");
  }
};
