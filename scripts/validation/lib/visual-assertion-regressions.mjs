#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { writeSvgImageFixtures } from "./visual-assertion-svg-image-fixtures.mjs";
import { runPngNonblankRegression } from "./visual-assertion-png-regression.mjs";
import {
  checkArtifactDirectory,
  checkArtifactFileSymlink,
} from "./visual-assertion-artifact-boundaries.mjs";
import { writeDrawioArtifactFixtures } from "./visual-assertion-drawio-artifact-fixtures.mjs";
import { writeDrawioGraphFixtures } from "./visual-assertion-drawio-graph-fixtures.mjs";
import { checkPublicStaticDependency } from "./visual-assertion-drawio-reports.mjs";
import {
  checkDrawioArtifacts,
  checkDrawioDigestAndPolicies,
} from "./visual-assertion-drawio-artifacts.mjs";
import { checkDrawioGraph } from "./visual-assertion-drawio-graph.mjs";
import { writeSvgXmlFixtures } from "./visual-assertion-svg-xml-fixtures.mjs";
import { writeSvgRenderingFixtures } from "./visual-assertion-svg-rendering-fixtures.mjs";
import { checkSvgImagesAndThemes } from "./visual-assertion-svg-images.mjs";
import { checkSvgRendering } from "./visual-assertion-svg-rendering.mjs";
import { runMarkdownReferenceRegression } from "./visual-assertion-markdown-regression.mjs";
import { parseAssertion, validateVisualEvalCases } from "./visual-assertions.mjs";
import { extractVisualAssertionLines } from "./visual-assertion-markdown.mjs";

const expectFailure = function expectFailure(operation, message) {
  try {
    operation();
  } catch {
    return;
  }

  throw new Error(message);
};

const runMultilineAssertionRegression = function runMultilineAssertionRegression() {
  const assertions = extractVisualAssertionLines(`## Visual Assertions

- drawio_valid: result.drawio
  adaptive_colors=1 min_pages=2 uncompressed=1
- artifact_exists: result.drawio
`);

  if (
    assertions.length !== 2 ||
    assertions[0] !== "drawio_valid: result.drawio adaptive_colors=1 min_pages=2 uncompressed=1"
  ) {
    throw new Error(`visual assertion parser lost multiline options: ${assertions.join(" | ")}`);
  }

  parseAssertion(assertions[0]);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-conflict-"));

  try {
    const caseFile = path.join(temp, "conflicting-animation.md");
    fs.writeFileSync(
      caseFile,
      `## Visual Assertions

- drawio_valid: result.drawio animation_on=1
- drawio_valid: result.drawio animation_off=1
`,
    );
    const result = validateVisualEvalCases({ caseFiles: [caseFile], rootDir: temp });

    if (!result.errors.some((error) => error.includes("animation_on=1 and animation_off=1"))) {
      throw new Error("conflicting per-glob animation requirements passed visual eval validation");
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

const runSvgValidRegression = function runSvgValidRegression() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-svg-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-outside-"));

  try {
    checkArtifactDirectory(temp, outside, expectFailure);

    const svgFixtures = writeSvgImageFixtures(temp);

    writeSvgRenderingFixtures(temp);
    writeSvgXmlFixtures(temp);

    fs.writeFileSync(
      path.join(outside, "outside.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg"><text>Secret</text></svg>',
    );
    fs.symlinkSync(path.join(outside, "outside.svg"), path.join(temp, "leak.svg"));

    writeDrawioArtifactFixtures(temp, svgFixtures);
    writeDrawioGraphFixtures(temp, outside);

    checkArtifactFileSymlink(temp, expectFailure);

    checkSvgImagesAndThemes(temp, expectFailure);

    checkDrawioArtifacts(temp, expectFailure);

    checkPublicStaticDependency();

    checkDrawioGraph(temp, expectFailure);

    checkDrawioDigestAndPolicies(temp, svgFixtures.embeddedSvgPayload, expectFailure);
    checkSvgRendering(temp, expectFailure);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
};

export const runVisualAssertionRegressions = () => {
  runMultilineAssertionRegression();
  runPngNonblankRegression(expectFailure);
  runMarkdownReferenceRegression(expectFailure);
  runSvgValidRegression();
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runVisualAssertionRegressions();
  console.log("Validated visual assertion fixture regressions.");
}
