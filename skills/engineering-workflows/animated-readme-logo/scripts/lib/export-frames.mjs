import { fail } from "./export-errors.mjs";
import { assertSelfContainedSvg } from "./export-svg-input.mjs";

const renderFrame = async function renderFrame(config, sourceSvg, frameIndex) {
  let svg;

  try {
    svg = await config.renderFrame(
      Object.freeze({
        sourceSvg,
        frameIndex,
        timeSeconds: frameIndex / config.fps,
        width: config.width,
        height: config.height,
        fps: config.fps,
        frameCount: config.frameCount,
      }),
    );
  } catch {
    fail("RECIPE_FAILED", `renderFrame failed for frame ${frameIndex}`);
  }

  assertSelfContainedSvg(svg, config.width, config.height, `frame ${frameIndex}`);

  return svg;
};

const consumeFrameByteBudget = function consumeFrameByteBudget(totalBytes, svg, maximumBytes) {
  const frameBytes = Buffer.byteLength(svg, "utf-8");

  if (frameBytes > maximumBytes - totalBytes) {
    fail("INVALID_FRAME", `rendered SVG frames exceed the cumulative ${maximumBytes}-byte limit`);
  }

  return totalBytes + frameBytes;
};

const renderedFrames = async function* renderedFrames(config, sourceSvg) {
  for (let frameIndex = 0; frameIndex < config.frameCount; frameIndex += 1) {
    yield renderFrame(config, sourceSvg, frameIndex);
  }
};

const renderFramePass = async function renderFramePass(config, sourceSvg) {
  const frames = [];
  let totalFrameBytes = 0;

  for await (const frame of renderedFrames(config, sourceSvg)) {
    totalFrameBytes = consumeFrameByteBudget(totalFrameBytes, frame, config.maxTotalFrameBytes);
    frames.push(frame);
  }

  return frames;
};

export const checkRecipe = async function checkRecipe(config, sourceSvg) {
  const verifiedFrames = await renderFramePass(config, sourceSvg);
  const comparisonFrames = await renderFramePass(config, sourceSvg);

  for (let frameIndex = 0; frameIndex < config.frameCount; frameIndex += 1) {
    if (verifiedFrames[frameIndex] !== comparisonFrames[frameIndex]) {
      fail("NONDETERMINISTIC_RECIPE", `frame ${frameIndex} changes between identical passes`);
    }
  }

  return verifiedFrames;
};
