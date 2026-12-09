import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";

const svgCases = [
  ["svg_valid: valid.svg"],
  ["svg_valid: drawio-doctype.svg"],
  ["svg_theme: fixed-light.svg light"],
  ["svg_theme: fixed-dark.svg dark"],
  ["svg_theme: adaptive.svg adaptive"],
  ["svg_theme: fixed-light.svg dark", "fixed-light SVG passed a dark theme assertion"],
  [
    "svg_theme: valid.svg light",
    "SVG without a declared color scheme passed a fixed theme assertion",
  ],
  [
    "svg_theme: quoted-theme-lookalike.svg light",
    "quoted color-scheme lookalike passed a fixed theme assertion",
  ],
  [
    "svg_theme: fixed-light.svg sepia",
    "unsupported SVG theme assertion value was accepted",
    "parse",
  ],
  [
    "svg_theme: unsupported-theme.svg adaptive",
    "unsupported extra color-scheme token passed an adaptive theme assertion",
  ],
  ["svg_contains: valid.svg Client"],
  ["svg_self_contained_images: embedded-image.svg"],
  ["svg_self_contained_images: nested-embedded-image.svg"],
  ...["nested-unsafe-object.svg", "nested-unsafe-srcset.svg", "nested-unsafe-image-set.svg"].map(
    (nestedUnsafeSvg) => [
      `svg_self_contained_images: ${nestedUnsafeSvg}`,
      `${nestedUnsafeSvg} passed svg_self_contained_images`,
    ],
  ),
  ["svg_self_contained_images: embedded-image-with-png-fallback.svg"],
  ["svg_self_contained_images: embedded-use-image.svg"],
  ["svg_self_contained_images: embedded-compact-arc-image.svg"],
  ["svg_self_contained_images: embedded-stroked-open-path-image.svg"],
  ...[
    "embedded-zero-length-round-image.svg",
    "embedded-zero-length-square-image.svg",
    "embedded-stroked-collinear-image.svg",
    "embedded-stroked-collinear-polyline-image.svg",
    "embedded-filled-non-collinear-image.svg",
    "embedded-resolved-local-resources-image.svg",
    "resolved-local-resources.svg",
  ].map((safeEmbeddedSvg) => [`svg_self_contained_images: ${safeEmbeddedSvg}`]),
  ["svg_self_contained_images: local-resource-hrefs.svg"],
  [
    "svg_self_contained_images: mixed-image.svg",
    "mixed remote SVG image source passed svg_self_contained_images",
  ],
  ...[
    "foreign-namespace-image.svg",
    "empty-embedded-image.svg",
    "invalid-embedded-image.svg",
    "malformed-percent-image.svg",
    "empty-bounded-image.svg",
    "empty-path-image.svg",
    "zero-sized-image.svg",
    "empty-text-image.svg",
    "malformed-path-image.svg",
    "incomplete-path-image.svg",
    "zero-length-path-image.svg",
    "open-fill-only-path-image.svg",
    "zero-length-butt-path-image.svg",
    "collinear-polyline-fill-only-image.svg",
    "collinear-polygon-fill-only-image.svg",
    "missing-local-image-fragment-image.svg",
    "missing-local-css-fragment-image.svg",
    "embedded-xml-stylesheet-image.svg",
    "embedded-xml-base-image.svg",
    "embedded-animation-image.svg",
    "transparent-current-color-image.svg",
    "stylesheet-hidden-image.svg",
    "rgb-alpha-zero-image.svg",
    "inherited-transparent-current-color-image.svg",
    "nonfinite-path-image.svg",
    "nonfinite-polyline-image.svg",
    "nonfinite-polygon-image.svg",
    "invalid-png-fallback.svg",
    "oversized-png-fallback.svg",
    "foreign-object-remote.svg",
    "css-remote.svg",
    "external-use.svg",
    "external-linear-gradient.svg",
    "external-radial-gradient.svg",
    "external-pattern.svg",
    "external-filter.svg",
    "external-mpath.svg",
    "external-animate.svg",
    "smil-set-mutation.svg",
    "smil-animate-values-mutation.svg",
    "missing-local-image-fragment.svg",
    "missing-local-css-fragment.svg",
    "srcset-remote.svg",
    "remote-text-path.svg",
    "remote-iframe.svg",
    "javascript-link.svg",
    "inline-script.svg",
    "xml-stylesheet.svg",
    "xml-base.svg",
  ].map((unsafeSvg) => [
    `svg_self_contained_images: ${unsafeSvg}`,
    `${unsafeSvg} passed svg_self_contained_images`,
  ]),
];

export const checkSvgImagesAndThemes = (root, expectFailure) => {
  const artifacts = listArtifacts(root);

  for (const [assertion, message, stage] of svgCases) {
    if (stage === "parse") {
      expectFailure(() => parseAssertion(assertion), message);
    } else if (message) {
      expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);
    } else {
      evaluateAssertion(parseAssertion(assertion), artifacts);
    }
  }
};
