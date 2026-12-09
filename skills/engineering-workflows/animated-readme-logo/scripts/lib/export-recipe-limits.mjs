import { fail } from "./export-errors.mjs";

export const exportByteLimits = Object.freeze({ frame: 8 * 1024 * 1024, gif: 20 * 1024 * 1024 });

const MAX_DIMENSION = 4096;
const MAX_FRAME_COUNT = 1000;
const MAX_TOTAL_FRAME_BYTES = 4 * exportByteLimits.frame;
const MAX_TOTAL_PIXELS = 250_000_000;
const DEFAULT_GIF_BYTES = 5 * 1024 * 1024;
const DEFAULT_GIF_COLORS = 128;

const supportedFields = new Set([
  "schemaVersion",
  "source",
  "staticOutput",
  "animatedOutput",
  "width",
  "height",
  "fps",
  "frameCount",
  "maxTotalFrameBytes",
  "maxFileBytes",
  "gifMaxColors",
  "preserveTransparency",
  "renderFrame",
]);

export const assertRecipeKeys = (recipe) => {
  for (const key of Object.keys(recipe)) {
    if (!supportedFields.has(key)) {
      fail("INVALID_RECIPE", "recipe contains an unsupported field");
    }
  }
};

const positiveInteger = (value, label, maximum) => {
  if (!Number.isSafeInteger(value) || value <= 0 || value > maximum) {
    fail("INVALID_RECIPE", `${label} must be a positive integer no greater than ${maximum}`);
  }

  return value;
};

export const readFrameGeometry = (recipe) => {
  const width = positiveInteger(recipe.width, "width", MAX_DIMENSION);
  const height = positiveInteger(recipe.height, "height", MAX_DIMENSION);
  const fps = positiveInteger(recipe.fps, "fps", 60);
  const frameCount = positiveInteger(recipe.frameCount, "frameCount", MAX_FRAME_COUNT);

  if (frameCount < 2) {
    fail("INVALID_RECIPE", "frameCount must be at least 2 for an animated export");
  }

  if (width * height * frameCount > MAX_TOTAL_PIXELS) {
    fail("INVALID_RECIPE", `recipe exceeds the ${MAX_TOTAL_PIXELS}-pixel export-work limit`);
  }

  return { width, height, fps, frameCount };
};

const readTransparency = (recipe) => {
  const preserveTransparency = recipe.preserveTransparency ?? true;

  if (preserveTransparency !== true && preserveTransparency !== false) {
    fail("INVALID_RECIPE", "preserveTransparency must be a boolean when provided");
  }

  return preserveTransparency;
};

export const readExportLimits = (recipe) => {
  const maxTotalFrameBytes = positiveInteger(
    recipe.maxTotalFrameBytes ?? MAX_TOTAL_FRAME_BYTES,
    "maxTotalFrameBytes",
    MAX_TOTAL_FRAME_BYTES,
  );

  const maxFileBytes = positiveInteger(
    recipe.maxFileBytes ?? DEFAULT_GIF_BYTES,
    "maxFileBytes",
    exportByteLimits.gif,
  );

  const preserveTransparency = readTransparency(recipe);

  const gifMaxColors = positiveInteger(
    recipe.gifMaxColors ?? DEFAULT_GIF_COLORS,
    "gifMaxColors",
    256,
  );

  const minimumGifColors = preserveTransparency ? 3 : 2;

  if (gifMaxColors < minimumGifColors) {
    fail(
      "INVALID_RECIPE",
      `gifMaxColors must be at least ${minimumGifColors} when preserveTransparency is ${preserveTransparency}`,
    );
  }

  return { maxTotalFrameBytes, maxFileBytes, gifMaxColors, preserveTransparency };
};
