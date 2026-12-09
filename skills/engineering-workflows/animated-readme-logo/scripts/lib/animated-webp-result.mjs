import { fail, result } from "./animated-image-checks.mjs";

const finishAnimation = ({ width, height, animSeen, frameCount, loopCount, staticDimensions }) => {
  if (!animSeen || frameCount === 0) {
    fail("INCOMPLETE_ANIMATION", "animated WebP lacks ANIM or ANMF chunks");
  }

  if (staticDimensions) {
    fail("INVALID_ANIMATED_WEBP", "animated WebP contains a top-level image chunk");
  }

  return result("webp", { width, height }, { frameCount, loopCount });
};

export const finishWebp = ({
  width,
  height,
  extended,
  animationFlag,
  animSeen,
  frameCount,
  loopCount,
  staticDimensions,
}) => {
  if (animationFlag) {
    return finishAnimation({ width, height, animSeen, frameCount, loopCount, staticDimensions });
  }

  if (animSeen || frameCount > 0) {
    fail("UNDECLARED_ANIMATION", "WebP animation chunks lack the VP8X flag");
  }

  if (!staticDimensions) {
    fail("MISSING_WEBP_IMAGE", "static WebP contains no VP8 or VP8L image");
  }

  if (
    extended &&
    ![staticDimensions.width === width, staticDimensions.height === height].every(Boolean)
  ) {
    fail("CANVAS_DIMENSION_MISMATCH", "WebP VP8X and image dimensions differ");
  }

  const canvas = extended ? { width, height } : staticDimensions;

  return result("webp", canvas, { frameCount: 1, loopCount: null });
};
