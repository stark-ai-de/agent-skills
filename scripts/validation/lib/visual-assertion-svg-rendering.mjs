import fs from "node:fs";
import path from "node:path";
import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";

const assertFlowAnimation = (temp, expectFailure) => {
  evaluateAssertion(
    parseAssertion("svg_contains: split-visible-text.svg Audit Log"),
    listArtifacts(temp),
  );
  evaluateAssertion(
    parseAssertion("svg_has_flow_animation: animated-flow.svg"),
    listArtifacts(temp),
  );
  fs.copyFileSync(path.join(temp, "animated-flow.svg"), path.join(temp, "animation-set-good.svg"));
  fs.copyFileSync(path.join(temp, "paused-flow.svg"), path.join(temp, "animation-set-bad.svg"));
  const artifacts = listArtifacts(temp);

  for (const [file, message] of [
    [
      "animation-set-*.svg",
      "wildcard flow-animation assertion passed when only one matched SVG animated",
    ],
    ["paused-flow.svg", "paused SVG connector animation passed svg_has_flow_animation"],
    [
      "missing-flow-keyframes.svg",
      "SVG animation without matching keyframes passed svg_has_flow_animation",
    ],
  ]) {
    expectFailure(
      () => evaluateAssertion(parseAssertion(`svg_has_flow_animation: ${file}`), artifacts),
      message,
    );
  }

  for (const invalidFlowAnimation of [
    "zero-offset-flow.svg",
    "delay-only-flow.svg",
    "transparent-rgba-flow.svg",
    "transparent-hex-flow.svg",
    "transparent-current-color-flow.svg",
  ]) {
    expectFailure(
      () =>
        evaluateAssertion(
          parseAssertion(`svg_has_flow_animation: ${invalidFlowAnimation}`),
          listArtifacts(temp),
        ),
      `${invalidFlowAnimation} passed svg_has_flow_animation`,
    );
  }
};

const assertTextVisibility = (artifacts) => {
  evaluateAssertion(parseAssertion("svg_not_contains: metadata-only.svg Client"), artifacts);
  evaluateAssertion(parseAssertion("svg_not_contains: hidden-text.svg Client"), artifacts);
  evaluateAssertion(parseAssertion("svg_not_contains: fill-none.svg Client"), artifacts);
  evaluateAssertion(parseAssertion("svg_not_contains: fill-opacity-zero.svg Client"), artifacts);
  evaluateAssertion(parseAssertion("svg_contains: stroke-visible.svg Client"), artifacts);
  evaluateAssertion(parseAssertion("svg_contains: child-fill-override.svg Client"), artifacts);
};

const assertRenderableSvg = (temp, expectFailure) => {
  expectFailure(
    () => evaluateAssertion(parseAssertion("svg_valid: invalid.svg"), listArtifacts(temp)),
    "malformed SVG passed svg_valid",
  );

  expectFailure(
    () => evaluateAssertion(parseAssertion("svg_valid: not-svg.svg"), listArtifacts(temp)),
    "non-SVG XML root passed svg_valid",
  );

  expectFailure(
    () => evaluateAssertion(parseAssertion("svg_valid: wrong-namespace.svg"), listArtifacts(temp)),
    "non-SVG namespace passed svg_valid",
  );

  for (const renderable of [
    "stroked-open-path.svg",
    "zero-length-round-path.svg",
    "zero-length-square-path.svg",
    "stroked-collinear-polygon.svg",
    "stroked-collinear-polyline.svg",
    "filled-non-collinear-polyline.svg",
  ]) {
    evaluateAssertion(parseAssertion(`svg_valid: ${renderable}`), listArtifacts(temp));
  }

  for (const nonRenderable of [
    "empty-root.svg",
    "incomplete-path.svg",
    "zero-length-path.svg",
    "open-fill-only-path.svg",
    "nonfinite-path.svg",
    "nonfinite-polyline.svg",
    "nonfinite-polygon.svg",
    "zero-length-butt-path.svg",
    "collinear-polyline-fill-only.svg",
    "collinear-polygon-fill-only.svg",
    "stylesheet-hidden.svg",
    "stylesheet-transparent.svg",
    "unresolved-paint.svg",
    "rgb-alpha-zero.svg",
    "inherited-transparent-current-color.svg",
  ]) {
    expectFailure(
      () => evaluateAssertion(parseAssertion(`svg_valid: ${nonRenderable}`), listArtifacts(temp)),
      `${nonRenderable} passed svg_valid`,
    );
  }
};

const assertSvgLimits = (temp, expectFailure) => {
  expectFailure(
    () =>
      evaluateAssertion(parseAssertion("svg_valid: invalid-attribute.svg"), listArtifacts(temp)),
    "malformed SVG attribute passed svg_valid",
  );

  expectFailure(
    () => evaluateAssertion(parseAssertion("svg_valid: invalid-utf8.svg"), listArtifacts(temp)),
    "invalid UTF-8 SVG passed svg_valid",
  );

  for (const unsafeXml of ["entity.svg", "doctype.svg", "utf16-entity.svg"]) {
    expectFailure(
      () => evaluateAssertion(parseAssertion(`svg_valid: ${unsafeXml}`), listArtifacts(temp)),
      `${unsafeXml} passed svg_valid`,
    );
  }

  for (const oversizedStructure of ["too-many-elements.svg", "too-deep.svg"]) {
    expectFailure(
      () =>
        evaluateAssertion(parseAssertion(`svg_valid: ${oversizedStructure}`), listArtifacts(temp)),
      `${oversizedStructure} bypassed SVG structural limits`,
    );
  }
};

const assertInvisibleText = (temp, expectFailure) => {
  for (const invisible of [
    "metadata-only.svg",
    "hidden-text.svg",
    "fill-none.svg",
    "fill-opacity-zero.svg",
    "font-size-zero.svg",
    "inherited-font-size-zero.svg",
    "transparent-current-color.svg",
    "clipped-text.svg",
    "calculated-opacity.svg",
    "zero-stroke-width.svg",
  ]) {
    expectFailure(
      () =>
        evaluateAssertion(parseAssertion(`svg_contains: ${invisible} Client`), listArtifacts(temp)),
      `${invisible} passed visible svg_contains`,
    );
  }
};

const assertCanvasDimensions = (temp, expectFailure) => {
  const canvasArtifacts = listArtifacts(temp);
  evaluateAssertion(
    parseAssertion("svg_png_dimensions_match: matching-canvas.svg matching-canvas.png"),
    canvasArtifacts,
  );
  expectFailure(
    () =>
      evaluateAssertion(
        parseAssertion("svg_png_dimensions_match: matching-canvas.svg mismatched-canvas.png"),
        canvasArtifacts,
      ),
    "SVG/PNG canvas assertion accepted mismatched dimensions",
  );
  expectFailure(
    () =>
      evaluateAssertion(
        parseAssertion("svg_png_dimensions_match: valid.svg matching-canvas.png"),
        canvasArtifacts,
      ),
    "SVG/PNG canvas assertion accepted an SVG without explicit dimensions",
  );
  expectFailure(
    () => parseAssertion("svg_png_dimensions_match: matching-canvas.svg"),
    "SVG/PNG canvas assertion accepted a missing PNG glob",
  );
};

export const checkSvgRendering = (temp, expectFailure) => {
  assertFlowAnimation(temp, expectFailure);
  assertTextVisibility(listArtifacts(temp));
  assertRenderableSvg(temp, expectFailure);
  assertSvgLimits(temp, expectFailure);
  assertInvisibleText(temp, expectFailure);
  assertCanvasDimensions(temp, expectFailure);
};
