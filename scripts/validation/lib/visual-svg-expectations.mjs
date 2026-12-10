const normalizedText = (text) => text.toLowerCase().replaceAll(/\s+/gu, " ").trim();

const valid = ({ assertion, matches, svgInfo }) => {
  for (const { file, rel } of matches) {
    if (svgInfo(file).renderableGraphics <= 0) {
      throw new Error(`${assertion.raw}: ${rel} has no visible renderable graphic`);
    }
  }
};

const theme = ({ assertion, matches, svgInfo }) => {
  for (const { file, rel } of matches) {
    const actual = svgInfo(file).theme || "unspecified";

    if (actual !== assertion.theme) {
      throw new Error(`${assertion.raw}: ${rel} declares ${actual}, not ${assertion.theme}`);
    }
  }
};

const contains = ({ assertion, matches, svgInfo }) => {
  const needle = normalizedText(assertion.text);

  const passing = matches.some(({ file }) =>
    normalizedText(svgInfo(file).visibleText).includes(needle),
  );

  if (!passing) {
    throw new Error(`${assertion.raw}: no SVG contains expected visible text`);
  }
};

const notContains = ({ assertion, matches, svgInfo }) => {
  const needle = normalizedText(assertion.text);

  const failing = matches.find(({ file }) =>
    normalizedText(svgInfo(file).visibleText).includes(needle),
  );

  if (failing) {
    throw new Error(`${assertion.raw}: ${failing.rel} contains forbidden visible text`);
  }
};

const hasFlowAnimation = ({ assertion, matches, svgInfo }) => {
  for (const { file, rel } of matches) {
    const info = svgInfo(file);

    if (
      !(
        info.renderableGraphics > 0 &&
        info.flowAnimation &&
        info.externalReferences === 0 &&
        info.unsupportedImages === 0
      )
    ) {
      throw new Error(
        `${assertion.raw}: ${rel} lacks active self-contained connector flow animation`,
      );
    }
  }
};

const selfContainedImages = ({ assertion, matches, svgInfo }) => {
  for (const { file, rel } of matches) {
    const info = svgInfo(file);

    if (
      info.embeddedSvgImages <= 0 ||
      info.externalReferences !== 0 ||
      info.unsupportedImages !== 0
    ) {
      throw new Error(`${assertion.raw}: ${rel} lacks self-contained embedded SVG images`);
    }
  }
};

const evaluators = new Map([
  ["svg_valid", valid],
  ["svg_theme", theme],
  ["svg_contains", contains],
  ["svg_not_contains", notContains],
  ["svg_has_flow_animation", hasFlowAnimation],
  ["svg_self_contained_images", selfContainedImages],
]);

export const evaluateSvgExpectation = (context) => {
  evaluators.get(context.assertion.kind)(context);
};
