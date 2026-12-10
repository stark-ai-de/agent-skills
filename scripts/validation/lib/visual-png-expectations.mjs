import { decodedPngInfo } from "./visual-png-info.mjs";

export const evaluatePngDimensions = ({ assertion, matches }) => {
  const { min_width: minWidth, min_height: minHeight } = assertion.options;

  for (const { file, rel } of matches) {
    const { width, height } = decodedPngInfo(file);

    if (width < minWidth || height < minHeight) {
      throw new Error(`${assertion.raw}: ${rel} does not meet required dimensions`);
    }
  }
};

export const evaluatePngNonblank = ({ assertion, matches }) => {
  const { min_size: minSize } = assertion.options;

  for (const { file, rel } of matches) {
    const { width, height, size, nonblank } = decodedPngInfo(file);

    if (width <= 0 || height <= 0 || size < minSize || !nonblank) {
      throw new Error(`${assertion.raw}: ${rel} failed decoded nonblank pixel check`);
    }
  }
};

const pixelsDifferAt = (left, right, offset) =>
  left[offset] !== right[offset] ||
  left[offset + 1] !== right[offset + 1] ||
  left[offset + 2] !== right[offset + 2] ||
  left[offset + 3] !== right[offset + 3];

const changedPixelPercent = (left, right) => {
  const { canonicalPixels, width, height } = left;
  let changedPixels = 0;

  for (let offset = 0; offset < canonicalPixels.length; offset += 4) {
    if (pixelsDifferAt(canonicalPixels, right.canonicalPixels, offset)) {
      changedPixels += 1;
    }
  }

  return (changedPixels * 100) / (width * height);
};

const assertMinimumChangedPixels = (left, right, assertion) => {
  if (!(assertion.minChangedBasisPoints > 0)) {
    return;
  }

  const changedPercent = changedPixelPercent(left, right);

  if (changedPercent < assertion.minChangedBasisPoints / 100) {
    throw new Error(
      `${assertion.raw}: only ${changedPercent.toFixed(3)}% of decoded PNG pixels differ`,
    );
  }
};

export const evaluatePngPixelsDiffer = ({ assertion, artifacts, matches, matchingArtifacts }) => {
  const otherMatches = matchingArtifacts(artifacts, assertion.otherGlob);

  if (matches.length !== 1 || otherMatches.length !== 1) {
    throw new Error(`${assertion.raw}: each PNG glob must match exactly one artifact`);
  }

  const [leftMatch] = matches;
  const [rightMatch] = otherMatches;
  const left = decodedPngInfo(leftMatch.file);
  const right = decodedPngInfo(rightMatch.file);

  if (left.width !== right.width || left.height !== right.height) {
    throw new Error(`${assertion.raw}: PNG dimensions differ`);
  }

  if (left.pixelDigest === right.pixelDigest) {
    throw new Error(`${assertion.raw}: decoded PNG pixels are identical`);
  }

  assertMinimumChangedPixels(left, right, assertion);
};
