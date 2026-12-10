import { assertCanvas, fail } from "./animated-image-checks.mjs";

export const checkFrameOrder = (
  data,
  { seenActl, frameCount, currentFrameHasData, expectedSequence },
  limits,
) => {
  if (!seenActl || data.length !== 26) {
    fail("INVALID_FCTL", "APNG fcTL requires acTL and must be 26 bytes");
  }

  if (frameCount > 0 && !currentFrameHasData) {
    fail("MISSING_FRAME_DATA", "APNG frame has no IDAT or fdAT data");
  }

  if (frameCount >= limits.maxFrames) {
    fail("FRAME_LIMIT", "APNG frame count exceeds the limit");
  }

  const sequence = data.readUInt32BE(0);

  if (sequence !== expectedSequence) {
    fail("APNG_SEQUENCE", "APNG sequence numbers are not contiguous");
  }
};

export const checkFrameBounds = (data, { width, height, frameCount, seenIdat }, limits) => {
  const frameWidth = data.readUInt32BE(4);
  const frameHeight = data.readUInt32BE(8);
  const x = data.readUInt32BE(12);
  const y = data.readUInt32BE(16);
  assertCanvas(frameWidth, frameHeight, limits, "APNG frame");

  if (
    frameCount === 0 &&
    !seenIdat &&
    ![frameWidth === width, frameHeight === height, x === 0, y === 0].every(Boolean)
  ) {
    fail(
      "INVALID_FCTL",
      "APNG first frame control before IDAT must match the full default-image canvas",
    );
  }

  if (x + frameWidth > width || y + frameHeight > height) {
    fail("FRAME_OUT_OF_BOUNDS", "APNG frame exceeds the PNG canvas");
  }

  if (data[24] > 2 || data[25] > 1) {
    fail("INVALID_FCTL", "APNG dispose or blend operation is invalid");
  }
};
