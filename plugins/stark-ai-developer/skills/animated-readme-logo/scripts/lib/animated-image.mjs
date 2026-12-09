import { inspectGif } from "./animated-gif.mjs";
import { inspectWebp } from "./animated-webp.mjs";
import { AnimatedImageError, fail } from "./animated-image-checks.mjs";
import { inspectPng } from "./animated-png.mjs";
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
} from "node:fs";

export const DEFAULT_ANIMATED_IMAGE_LIMITS = Object.freeze({
  maxFileBytes: 20 * 1024 * 1024,
  maxChunkBytes: 8 * 1024 * 1024,
  maxFrames: 1000,
  maxDimension: 16_384,
  maxPixels: 64_000_000,
  maxChunks: 10_000,
});

const normalizeLimits = function normalizeLimits(options = {}) {
  const limits = { ...DEFAULT_ANIMATED_IMAGE_LIMITS, ...options };

  for (const [name, value] of Object.entries(limits)) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      fail("INVALID_LIMIT", `${name} must be a positive safe integer`, "usage");
    }
  }

  return limits;
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const IMAGE_FORMATS = [
  [(buffer) => ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6)), inspectGif],
  [(buffer) => buffer.subarray(0, 8).equals(PNG_SIGNATURE), inspectPng],
  [
    (buffer) =>
      buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP",
    inspectWebp,
  ],
];

const imageBuffer = (input) => {
  const isBuffer = Buffer.isBuffer(input);

  if (!isBuffer && !(input instanceof Uint8Array)) {
    fail("INVALID_INPUT", "input must be a Buffer or Uint8Array", "usage");
  }

  return isBuffer ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
};

export const inspectAnimatedImage = function inspectAnimatedImage(input, options = {}) {
  const limits = normalizeLimits(options);

  const buffer = imageBuffer(input);

  if (buffer.length === 0) {
    fail("EMPTY_FILE", "image file is empty");
  }

  if (buffer.length > limits.maxFileBytes) {
    fail("FILE_LIMIT", "image file exceeds the configured byte limit");
  }

  for (const [matches, inspect] of IMAGE_FORMATS) {
    if (matches(buffer)) {
      return inspect(buffer, limits);
    }
  }

  fail("UNSUPPORTED_FORMAT", "file is not a GIF, PNG/APNG, or WebP image");
};

const readImageBytes = (descriptor, limits) => {
  const stat = fstatSync(descriptor);

  if (!stat.isFile()) {
    fail("NOT_REGULAR_FILE", "input path is not a regular file", "io");
  }

  if (stat.size > limits.maxFileBytes) {
    fail("FILE_LIMIT", "image file exceeds the configured byte limit");
  }

  const buffer = Buffer.alloc(Math.min(stat.size, limits.maxFileBytes) + 1);
  let total = 0;

  while (total < buffer.length) {
    const read = readSync(descriptor, buffer, total, buffer.length - total, null);

    if (read === 0) {
      break;
    }

    total += read;
  }

  if (total > limits.maxFileBytes) {
    fail("FILE_LIMIT", "image file exceeds the configured byte limit");
  }

  return buffer.subarray(0, total);
};

export const inspectAnimatedImageFile = function inspectAnimatedImageFile(filePath, options = {}) {
  const limits = normalizeLimits(options);
  let descriptor;

  try {
    const pathStat = lstatSync(filePath);

    if (!pathStat.isFile()) {
      fail("NOT_REGULAR_FILE", "input path is not a regular file", "io");
    }

    const safeReadFlags =
      fsConstants.O_RDONLY + (fsConstants.O_NONBLOCK ?? 0) + (fsConstants.O_NOFOLLOW ?? 0);

    descriptor = openSync(filePath, safeReadFlags);

    return inspectAnimatedImage(readImageBytes(descriptor, limits), limits);
  } catch (error) {
    if (error instanceof AnimatedImageError) {
      throw error;
    }

    fail("READ_ERROR", `unable to read local image: ${error.message}`, "io");
  } finally {
    if (descriptor !== undefined) {
      closeSync(descriptor);
    }
  }
};
