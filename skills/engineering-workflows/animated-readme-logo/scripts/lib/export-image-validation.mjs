import { fail } from "./export-errors.mjs";
import { inspectAnimatedImageFile } from "./animated-image.mjs";
import { exportByteLimits } from "./export-recipe-limits.mjs";

const MAX_GIF_BYTES = exportByteLimits.gif;

export const strictlyInspectStaticPng = function strictlyInspectStaticPng(file, width, height) {
  let inspected;

  try {
    inspected = inspectAnimatedImageFile(file, {
      maxFileBytes: MAX_GIF_BYTES,
      maxFrames: 1,
      maxDimension: Math.max(width, height),
    });
  } catch {
    fail("INVALID_STATIC_PNG", "sanitized static PNG failed strict structural inspection");
  }

  if (
    inspected.format !== "png" ||
    inspected.width !== width ||
    inspected.height !== height ||
    inspected.frameCount !== 1
  ) {
    fail("INVALID_STATIC_PNG", `static PNG must be ${width} by ${height} and contain one frame`);
  }
};

const expectedGifFrameDelays = function expectedGifFrameDelays(frameCount, fps) {
  const delays = [];

  for (let index = 0; index < frameCount - 1; index += 1) {
    delays.push(Math.round(((index + 1) * 100) / fps) - Math.round((index * 100) / fps));
  }

  delays.push(Math.round(100 / fps));

  return delays;
};

const matchesAnimationGeometry = function matchesAnimationGeometry(inspected, config) {
  return (
    inspected.format === "gif" &&
    inspected.width === config.width &&
    inspected.height === config.height &&
    inspected.frameCount === config.frameCount &&
    inspected.loopCount === 0
  );
};

export const validateAnimatedGif = function validateAnimatedGif(file, config) {
  let inspected;

  try {
    inspected = inspectAnimatedImageFile(file, {
      maxFileBytes: config.maxFileBytes,
      maxFrames: config.frameCount,
      maxDimension: Math.max(config.width, config.height),
    });
  } catch {
    fail("INVALID_ANIMATED_GIF", "animated GIF failed strict structural inspection");
  }

  if (!matchesAnimationGeometry(inspected, config)) {
    fail(
      "INVALID_ANIMATED_GIF",
      `GIF must be ${config.width} by ${config.height}, contain ${config.frameCount} frames, and loop infinitely`,
    );
  }

  const expectedDelays = expectedGifFrameDelays(config.frameCount, config.fps);

  const timingMatches =
    inspected.frameDelaysCentiseconds?.length === expectedDelays.length &&
    expectedDelays.every(
      (expectedDelay, index) => inspected.frameDelaysCentiseconds[index] === expectedDelay,
    );

  if (inspected.graphicControlCount !== config.frameCount || !timingMatches) {
    fail(
      "INVALID_ANIMATED_GIF",
      `GIF frame delays must match ${expectedDelays.join(",")} centiseconds at ${config.fps} fps`,
    );
  }
};
