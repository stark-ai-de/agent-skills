import assert from "node:assert/strict";
import { svgStructureAndGeometryCases } from "./svg-structure-fixtures.mjs";
import { svgVisibilityAndReferenceCases } from "./svg-visibility-fixtures.mjs";

const checkRejectedSvgAndRepeatedPattern = ({ expectRun, fixture, svgValidator }) => {
  const invalidSvgs = [...svgStructureAndGeometryCases, ...svgVisibilityAndReferenceCases];

  for (const [name, source, expected] of invalidSvgs) {
    const file = fixture(name, source);
    expectRun(`SVG rejects ${name}`, "python3", [svgValidator, file], [1, expected]);
  }

  const repeatedPatternSvg = fixture(
    "repeated-pattern-visibility.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1">${'<rect width="1" height="1" fill="none" stroke="none"/>'.repeat(
      3000,
    )}</pattern></defs>${'<rect x="1" y="1" width="8" height="8" fill="url(#paint)"/>'.repeat(
      3000,
    )}</svg>`,
  );

  expectRun(
    "repeated pattern visibility is memoized",
    "python3",
    [svgValidator, repeatedPatternSvg],
    [1, /no-renderable-graphic/u],
  );

  const deepGradientDefinitions = Array.from({ length: 130 }, (_, index) =>
    index === 129
      ? `<linearGradient id="g${index}"><stop stop-color="transparent"/></linearGradient>`
      : `<linearGradient id="g${index}" href="#g${index + 1}"/>`,
  ).join("");

  const deepGradientSvg = fixture(
    "deep-gradient-reference.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs>${deepGradientDefinitions}</defs><circle cx="5" cy="5" r="4" fill="url(#g0)"/></svg>`,
  );

  return { deepGradientSvg };
};

const gradientInheritanceDepthIsBoundedAndStructured = ({ run, svgValidator, deepGradientSvg }) => {
  const result = run("python3", [svgValidator, "--json", deepGradientSvg]);
  assert.equal(result.status, 1, result.output);
  assert.doesNotMatch(result.output, /RecursionError|Traceback/u);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.valid, false);
  assert.ok(parsed.errors.some((finding) => finding.code === "gradient-reference-depth"));
};

const makeReferenceLimitFixtures = ({ fixture }) => {
  const privateMarker = "private-reference-marker";

  const largeReferenceSvg = fixture(
    "large-private-reference.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><use href="https://example.com/${privateMarker.repeat(70_000)}"/></svg>`,
  );

  return { privateMarker, largeReferenceSvg };
};

const largeReferencesProduceBoundedPrivacySafeFindings = ({
  run,
  svgValidator,
  privateMarker,
  largeReferenceSvg,
}) => {
  const result = run("python3", [svgValidator, "--json", largeReferenceSvg]);
  assert.equal(result.status, 1, result.output.slice(0, 2000));
  assert.ok(result.stdout.length < 64 * 1024, result.stdout.length);
  assert.doesNotMatch(result.stdout, new RegExp(privateMarker, "u"));
  const parsed = JSON.parse(result.stdout);
  assert.ok(parsed.errors.some((finding) => finding.code === "external-reference"));
};

const makeFindingCapFixture = ({ fixture }) => {
  const findingCapSvg = fixture(
    "finding-cap.svg",
    String.raw`<svg xmlns:x="urn:private" width="0" height="0" viewBox="0 0 -1 0"><script id="same" onload="x" xml:base="/" href="https://example.com/private" x:private="x" style="animation:spin 1s;fill:u\72l(#same)/**/"/><animate/><image/><metadata/><style>@import "https://example.com/private.css";</style><path id="same" d="M1 1h1v1z"/></svg>`,
  );

  return { findingCapSvg };
};

const findingCountHasATerminalCap = ({ run, svgValidator, findingCapSvg }) => {
  const result = run("python3", [svgValidator, "--json", findingCapSvg]);
  assert.equal(result.status, 1, result.output);
  assert.ok(result.stdout.length < 64 * 1024, result.stdout.length);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.errors.at(-1).code, "too-many-findings");
  assert.equal(parsed.errors.length, 16);
};

export const checkSvgFindings = (context) => {
  Object.assign(context, checkRejectedSvgAndRepeatedPattern(context));
  context.check("gradient inheritance depth is bounded and structured", () =>
    gradientInheritanceDepthIsBoundedAndStructured(context),
  );
  Object.assign(context, makeReferenceLimitFixtures(context));
  context.check("large references produce bounded privacy-safe findings", () =>
    largeReferencesProduceBoundedPrivacySafeFindings(context),
  );
  Object.assign(context, makeFindingCapFixture(context));
  context.check("finding count has a terminal cap", () => findingCountHasATerminalCap(context));
};
