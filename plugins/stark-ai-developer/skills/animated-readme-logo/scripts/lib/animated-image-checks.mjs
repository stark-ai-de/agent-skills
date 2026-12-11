export class AnimatedImageError extends Error {
  constructor(code, message, category = "validation") {
    super(message);
    this.name = "AnimatedImageError";
    this.code = code;
    this.category = category;
  }
}

export const fail = function fail(code, message, category) {
  throw new AnimatedImageError(code, message, category);
};

export const requireBytes = function requireBytes(buffer, offset, length, context) {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || length < 0) {
    fail("INTERNAL_BOUNDS_ERROR", `invalid parser bounds for ${context}`);
  }

  if (offset < 0 || offset + length > buffer.length) {
    fail("TRUNCATED_FILE", `${context} is truncated at byte ${offset}`);
  }
};

export const assertCanvas = function assertCanvas(width, height, limits, context) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    fail("INVALID_DIMENSIONS", `${context} dimensions must be positive integers`);
  }

  if (
    width > limits.maxDimension ||
    height > limits.maxDimension ||
    width * height > limits.maxPixels
  ) {
    fail("DIMENSION_LIMIT", `${context} dimensions exceed configured limits`);
  }
};

const loopLabel = function loopLabel(loopCount) {
  if (loopCount === null) {
    return "unspecified";
  }

  return loopCount === 0 ? "infinite" : loopCount;
};

export const result = function result(
  format,
  { width, height },
  { frameCount, loopCount },
  details = {},
) {
  return {
    format,
    width,
    height,
    frameCount,
    animated: frameCount > 1,
    loopCount,
    loop: loopLabel(loopCount),
    ...details,
  };
};
