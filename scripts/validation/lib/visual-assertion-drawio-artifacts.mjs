import { createHash } from "node:crypto";
import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";

const artifactCases = [
  ["drawio_self_contained_svg: embedded-logo.drawio"],
  ["drawio_self_contained_svg: nested-embedded-logo.drawio"],
  [
    "drawio_self_contained_svg: nested-unsafe-object.drawio",
    "nested active object passed drawio_self_contained_svg",
  ],
  ["drawio_valid: embedded-logo.drawio"],
  ["drawio_valid: page-scoped.drawio adaptive_colors=1"],
  [
    "drawio_valid: partially-adaptive.drawio adaptive_colors=1",
    "multi-page draw.io artifact missing adaptive colors on one page passed adaptive_colors=1",
  ],
  [
    "drawio_valid: page-scoped.drawio adaptive_colors=2",
    "drawio_valid accepted adaptive_colors other than 1",
    "parse",
  ],
  ["drawio_self_contained_svg: terminal-image-style.drawio"],
  ["drawio_self_contained_svg: wrapped-embedded-logo.drawio"],
  ...[
    ["drawio_self_contained_svg", "wrapped-remote-logo.drawio", "wrapped remote image source"],
    ["drawio_valid", "wrapped-missing-geometry.drawio", "wrapped image without geometry"],
    ["drawio_valid", "malformed-percent.drawio", "malformed compressed percent encoding"],
    ["drawio_valid", "truncated-image-data-uri.drawio", "truncated image data URI"],
    ["drawio_valid", "malformed-percent-image.drawio", "malformed image percent encoding"],
    ["drawio_valid", "nonfinite-geometry.drawio", "non-finite mxGeometry coordinate"],
    ["drawio_valid", "nonfinite-point.drawio", "non-finite mxPoint coordinate"],
  ].map(([kind, invalidWrappedOrCompressed, message]) => [
    `${kind}: ${invalidWrappedOrCompressed}`,
    `${message} passed ${kind}`,
  ]),
  [
    "drawio_valid: embedded-logo.drawio animation_on=1",
    "draw.io artifact without directed or animated edges passed animation_on=1",
  ],
];

const digestCases = (embeddedSvgSha256) => [
  [`drawio_embeds_svg_sha256: embedded-logo.drawio ${embeddedSvgSha256}`],
  [`drawio_embeds_svg_sha256: embedded-logo.drawio ${embeddedSvgSha256} cell=logo`],
  [
    `drawio_embeds_svg_sha256: embedded-logo.drawio ${embeddedSvgSha256} cell=other-logo`,
    "embedded SVG digest passed with the wrong cell binding",
  ],
  [
    `drawio_embeds_svg_sha256: embedded-logo.drawio ${"0".repeat(64)}`,
    "wrong embedded SVG digest passed drawio_embeds_svg_sha256",
  ],
  [
    "drawio_embeds_svg_sha256: embedded-logo.drawio not-a-digest",
    "invalid embedded SVG digest was accepted",
    "parse",
  ],
];

const policyCases = [
  ["drawio_valid: embedded-logo.drawio min_pages=1 self_contained_svg=1 uncompressed=1"],
  [
    "drawio_valid: embedded-logo.drawio min_pages=2",
    "single-page draw.io artifact passed min_pages=2",
  ],
  [
    "drawio_valid: embedded-logo.drawio animation_on=1 animation_off=1",
    "contradictory drawio_valid animation options were accepted",
    "parse",
  ],
  ["drawio_valid: native-stencils.drawio uncompressed=1 min_native_stencils=3"],
  [
    "drawio_valid: native-stencils.drawio min_native_stencils=3",
    "native-stencil inspection without an uncompressed source was accepted",
    "parse",
  ],
  [
    "drawio_valid: animated-dependency.drawio animation_on=1",
    "animated structural dependency passed animation_on role separation",
  ],
  [
    "drawio_valid: animated-flow-without-arrow.drawio animation_on=1",
    "animated explicit flow without a static arrow passed animation_on",
  ],
  [
    "drawio_self_contained_svg: remote-logo.drawio",
    "remote draw.io image source passed drawio_self_contained_svg",
  ],
  [
    "drawio_self_contained_svg: remote-html-logo.drawio",
    "remote HTML image passed drawio_self_contained_svg",
  ],
  [
    "drawio_self_contained_svg: compressed-logo.drawio",
    "compressed draw.io source passed drawio_self_contained_svg",
  ],
  [
    "drawio_self_contained_svg: metadata-logo.drawio",
    "metadata text passed drawio_self_contained_svg",
  ],
];

const runCases = (cases, artifacts, expectFailure) => {
  for (const [assertion, message, stage] of cases) {
    if (stage === "parse") {
      expectFailure(() => parseAssertion(assertion), message);
    } else if (message) {
      expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);
    } else {
      evaluateAssertion(parseAssertion(assertion), artifacts);
    }
  }
};

export const checkDrawioArtifacts = (root, expectFailure) =>
  runCases(artifactCases, listArtifacts(root), expectFailure);

export const checkDrawioDigestAndPolicies = (root, embeddedSvgPayload, expectFailure) => {
  const embeddedSvgSha256 = createHash("sha256")
    .update(Buffer.from(embeddedSvgPayload, "base64"))
    .digest("hex");

  runCases([...digestCases(embeddedSvgSha256), ...policyCases], listArtifacts(root), expectFailure);
};
