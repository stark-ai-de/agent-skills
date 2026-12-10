import { decodeMarkdownEscapes } from "./visual-assertion-parse-common.mjs";
import {
  parseGlobOnlyAssertion,
  parseMarkdownReferenceAssertion,
  parsePngDimensionsAssertion,
  parsePngNonblankAssertion,
  parsePngPixelsDifferAssertion,
} from "./visual-assertion-parse-basic.mjs";
import {
  parseSvgPngDimensionsMatchAssertion,
  parseSvgThemeAssertion,
  parseSvgTextAssertion,
} from "./visual-assertion-parse-svg.mjs";
import {
  parseDrawioValidAssertion,
  parseDrawioGraphAssertion,
  parseDrawioEmbedsSvgSha256Assertion,
} from "./visual-assertion-parse-drawio.mjs";
import {
  evaluateDrawioValid,
  evaluateDrawioEmbedsSvgSha256,
  evaluateDrawioSelfContainedSvg,
  evaluateDrawioNativeStencilsEqual,
} from "./visual-drawio-artifact-checks.mjs";
import { extractVisualAssertionLines } from "./visual-assertion-markdown.mjs";
import { matchingArtifacts } from "./visual-artifact-walk.mjs";
import { evaluateDrawioGraph } from "./visual-drawio-graph-check.mjs";
// Shared maintainer-only assertions for repository eval and validation modules.
import fs from "node:fs";
import path from "node:path";
import { evaluateSvgPngDimensionsMatch } from "./visual-svg-png-dimensions.mjs";
import {
  evaluatePngDimensions,
  evaluatePngNonblank,
  evaluatePngPixelsDiffer,
} from "./visual-png-expectations.mjs";
import { evaluateSvgExpectation } from "./visual-svg-expectations.mjs";
import { evaluateMarkdownReference } from "./visual-markdown-destinations.mjs";
import { svgInfo } from "./visual-svg-inspection-result.mjs";

export const parseAssertion = function parseAssertion(raw) {
  const index = raw.indexOf(":");

  if (index === -1) {
    throw new Error("missing ':' separator");
  }

  const kind = raw.slice(0, index).trim();
  const value = raw.slice(index + 1).trim();
  const handler = ASSERTION_KIND_HANDLERS.get(kind);

  if (!handler) {
    throw new Error(`unsupported assertion kind ${JSON.stringify(kind)}`);
  }

  if (!value) {
    throw new Error("missing assertion value");
  }

  const parts = value.split(/\s+/u);
  const glob = decodeMarkdownEscapes(parts[0]);

  if (!glob) {
    throw new Error("missing artifact glob");
  }

  return handler.parse({ raw, kind, glob, parts });
};

const evaluateArtifactExists = function evaluateArtifactExists() {
  // Artifact matching already verified existence.
};

export const evaluateAssertion = function evaluateAssertion(assertion, artifacts) {
  const matches = matchingArtifacts(artifacts, assertion.glob);

  if (matches.length === 0) {
    throw new Error(`${assertion.raw}: no artifact matches ${assertion.glob}`);
  }

  const handler = ASSERTION_KIND_HANDLERS.get(assertion.kind);

  if (!handler) {
    throw new Error(`unsupported assertion kind ${JSON.stringify(assertion.kind)}`);
  }

  handler.evaluate({ assertion, artifacts, matches, svgInfo, matchingArtifacts });
};

const checkAnimationMode = function checkAnimationMode(parsed, animationModeByGlob) {
  if (parsed.kind !== "drawio_valid") {
    return;
  }

  let mode = null;

  if (parsed.options.animation_on) {
    mode = "on";
  }

  if (parsed.options.animation_off) {
    mode = "off";
  }

  const previous = animationModeByGlob.get(parsed.glob);

  if (mode && previous && previous !== mode) {
    throw new Error(
      `drawio_valid cannot require animation_on=1 and animation_off=1 for the same glob ${JSON.stringify(parsed.glob)}`,
    );
  }

  if (mode) {
    animationModeByGlob.set(parsed.glob, mode);
  }
};

const validateCaseAssertions = function validateCaseAssertions({
  assertions,
  artifacts,
  caseFile,
  rootDir,
  errors,
}) {
  const animationModeByGlob = new Map();

  for (const raw of assertions) {
    try {
      const parsed = parseAssertion(raw);
      checkAnimationMode(parsed, animationModeByGlob);

      if (artifacts) {
        evaluateAssertion(parsed, artifacts);
      }
    } catch (error) {
      const rel = path.relative(rootDir, caseFile).replaceAll("\\", "/");
      errors.push(`${rel}: ${raw}: ${error.message}`);
    }
  }
};

export const validateVisualEvalCases = function validateVisualEvalCases({
  caseFiles,
  artifacts = null,
  rootDir = process.cwd(),
}) {
  let visualCaseCount = 0;
  let assertionCount = 0;
  const errors = [];

  for (const caseFile of caseFiles) {
    const text = fs.readFileSync(caseFile, "utf-8");
    const assertions = extractVisualAssertionLines(text);

    if (!assertions.length) {
      continue;
    }

    visualCaseCount += 1;
    assertionCount += assertions.length;
    validateCaseAssertions({ assertions, artifacts, caseFile, rootDir, errors });
  }

  return { visualCaseCount, assertionCount, errors };
};

const ASSERTION_KIND_HANDLERS = new Map([
  ["artifact_exists", { parse: parseGlobOnlyAssertion, evaluate: evaluateArtifactExists }],
  [
    "markdown_image",
    { parse: parseMarkdownReferenceAssertion, evaluate: evaluateMarkdownReference },
  ],
  [
    "markdown_link",
    { parse: parseMarkdownReferenceAssertion, evaluate: evaluateMarkdownReference },
  ],
  ["png_dimensions", { parse: parsePngDimensionsAssertion, evaluate: evaluatePngDimensions }],
  ["png_nonblank", { parse: parsePngNonblankAssertion, evaluate: evaluatePngNonblank }],
  [
    "png_pixels_differ",
    { parse: parsePngPixelsDifferAssertion, evaluate: evaluatePngPixelsDiffer },
  ],
  [
    "svg_png_dimensions_match",
    { parse: parseSvgPngDimensionsMatchAssertion, evaluate: evaluateSvgPngDimensionsMatch },
  ],
  ["svg_valid", { parse: parseGlobOnlyAssertion, evaluate: evaluateSvgExpectation }],
  ["svg_theme", { parse: parseSvgThemeAssertion, evaluate: evaluateSvgExpectation }],
  ["svg_contains", { parse: parseSvgTextAssertion, evaluate: evaluateSvgExpectation }],
  ["svg_not_contains", { parse: parseSvgTextAssertion, evaluate: evaluateSvgExpectation }],
  ["svg_has_flow_animation", { parse: parseGlobOnlyAssertion, evaluate: evaluateSvgExpectation }],
  [
    "svg_self_contained_images",
    { parse: parseGlobOnlyAssertion, evaluate: evaluateSvgExpectation },
  ],
  ["drawio_valid", { parse: parseDrawioValidAssertion, evaluate: evaluateDrawioValid }],
  ["drawio_graph", { parse: parseDrawioGraphAssertion, evaluate: evaluateDrawioGraph }],
  [
    "drawio_embeds_svg_sha256",
    { parse: parseDrawioEmbedsSvgSha256Assertion, evaluate: evaluateDrawioEmbedsSvgSha256 },
  ],
  [
    "drawio_self_contained_svg",
    { parse: parseGlobOnlyAssertion, evaluate: evaluateDrawioSelfContainedSvg },
  ],
  [
    "drawio_native_stencils_equal",
    { parse: parseGlobOnlyAssertion, evaluate: evaluateDrawioNativeStencilsEqual },
  ],
]);
