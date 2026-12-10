import { fail, requireBytes } from "./animated-image-checks.mjs";

export const readGraphicControl = (buffer, offset, limits, pendingFrameDelay) => {
  requireBytes(buffer, offset, 6, "GIF graphic-control extension");

  if (buffer[offset] !== 4 || buffer[offset + 5] !== 0) {
    fail("INVALID_GIF_EXTENSION", "GIF graphic-control extension has invalid framing");
  }

  const controlPacked = buffer[offset + 1];

  if (controlPacked >= 16) {
    fail("INVALID_GIF_EXTENSION", "GIF graphic-control flags are invalid");
  }

  if (limits.maxChunkBytes < 4) {
    fail("CHUNK_LIMIT", "GIF graphic-control extension exceeds the chunk limit");
  }

  if (pendingFrameDelay !== null) {
    fail("CONFLICTING_GIF_CONTROL", "GIF frame has multiple graphic-control extensions");
  }

  return buffer.readUInt16LE(offset + 2);
};

export const readLoopCount = (extensionData, loopCount) => {
  if (extensionData.length !== 3 || extensionData[0] !== 1) {
    fail("INVALID_GIF_LOOP", "GIF loop extension payload is malformed");
  }

  const parsedLoop = extensionData.readUInt16LE(1);

  if (loopCount !== null && loopCount !== parsedLoop) {
    fail("CONFLICTING_LOOP_METADATA", "GIF contains conflicting loop metadata");
  }

  return parsedLoop;
};
