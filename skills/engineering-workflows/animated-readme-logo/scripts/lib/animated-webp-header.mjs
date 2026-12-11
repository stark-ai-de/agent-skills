import { assertCanvas, fail, requireBytes } from "./animated-image-checks.mjs";

export const checkRiffHeader = (buffer) => {
  requireBytes(buffer, 0, 12, "WebP RIFF header");

  if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP") {
    fail("INVALID_WEBP_SIGNATURE", "WebP RIFF signature is invalid");
  }

  const declaredSize = buffer.readUInt32LE(4) + 8;

  if (declaredSize !== buffer.length) {
    fail("WEBP_SIZE_MISMATCH", "WebP RIFF size does not match the file");
  }
};

export const readExtendedHeader = (data, { extended, chunkCount }, limits) => {
  if (extended || chunkCount !== 1 || data.length !== 10) {
    fail("INVALID_VP8X", "WebP VP8X must be the first chunk and exactly 10 bytes");
  }

  if ([data[0] >= 64, data[0] % 2, data[1], data[2], data[3]].some(Boolean)) {
    fail("INVALID_VP8X", "WebP VP8X reserved bits and bytes must be zero");
  }

  if ([data[0] >= 32, data[0] % 16 >= 4].some(Boolean)) {
    fail("HIDDEN_METADATA", "WebP ICC, EXIF, and XMP metadata flags are not allowed");
  }

  const animationFlag = data[0] % 4 >= 2;
  const width = data.readUIntLE(4, 3) + 1;
  const height = data.readUIntLE(7, 3) + 1;
  assertCanvas(width, height, limits, "WebP canvas");

  return { width, height, animationFlag };
};
