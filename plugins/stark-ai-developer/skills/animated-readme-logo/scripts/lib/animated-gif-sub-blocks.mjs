import { fail, requireBytes } from "./animated-image-checks.mjs";

export const readGifSubBlocks = (
  { buffer, cursor, limits, countChunk },
  context,
  capture = false,
) => {
  let total = 0;
  const parts = [];

  while (true) {
    requireBytes(buffer, cursor.offset, 1, `${context} sub-block length`);
    const length = buffer[cursor.offset];
    cursor.offset += 1;

    if (length === 0) {
      break;
    }

    countChunk(context);
    total += length;

    if (total > limits.maxChunkBytes) {
      fail("CHUNK_LIMIT", `${context} data exceeds the chunk limit`);
    }

    requireBytes(buffer, cursor.offset, length, `${context} sub-block`);

    if (capture) {
      parts.push(buffer.subarray(cursor.offset, cursor.offset + length));
    }

    cursor.offset += length;
  }

  return capture ? Buffer.concat(parts, total) : null;
};
