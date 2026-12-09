import { matchingArtifacts } from "./visual-artifact-walk.mjs";
import { decodedPngInfo } from "./visual-png-info.mjs";
import { svgInfo } from "./visual-svg-inspection-result.mjs";

export const evaluateSvgPngDimensionsMatch = function evaluateSvgPngDimensionsMatch({
  assertion,
  artifacts,
  matches,
}) {
  const otherMatches = matchingArtifacts(artifacts, assertion.otherGlob);

  if (matches.length !== 1 || otherMatches.length !== 1) {
    throw new Error(`${assertion.raw}: each SVG/PNG glob must match exactly one artifact`);
  }

  const svg = svgInfo(matches[0].file);
  const png = decodedPngInfo(otherMatches[0].file);

  if (svg.canvasWidth <= 0 || svg.canvasHeight <= 0) {
    throw new Error(`${assertion.raw}: SVG must declare positive px width and height`);
  }

  if (svg.canvasWidth !== png.width || svg.canvasHeight !== png.height) {
    throw new Error(
      `${assertion.raw}: SVG canvas ${svg.canvasWidth}x${svg.canvasHeight} does not match PNG ${png.width}x${png.height}`,
    );
  }
};
