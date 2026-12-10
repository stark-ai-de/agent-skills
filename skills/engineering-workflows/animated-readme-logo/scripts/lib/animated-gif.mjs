import { readGraphicControl, readLoopCount } from "./animated-gif-controls.mjs";
import { readGifSubBlocks } from "./animated-gif-sub-blocks.mjs";
import { assertCanvas, fail, requireBytes, result } from "./animated-image-checks.mjs";

const readGifHeader = (buffer, limits) => {
  requireBytes(buffer, 0, 13, "GIF header");
  const signature = buffer.toString("ascii", 0, 6);

  if (signature !== "GIF87a" && signature !== "GIF89a") {
    fail("INVALID_GIF_SIGNATURE", "GIF signature must be GIF87a or GIF89a");
  }

  const width = buffer.readUInt16LE(6);
  const height = buffer.readUInt16LE(8);
  assertCanvas(width, height, limits, "GIF canvas");
  const logicalPacked = buffer.readUInt8(10);
  const hasGlobalColorTable = logicalPacked >= 128;
  let offset = 13;

  if (hasGlobalColorTable) {
    const colorBytes = 3 * 2 ** ((logicalPacked % 8) + 1);

    if (colorBytes > limits.maxChunkBytes) {
      fail("CHUNK_LIMIT", "GIF global color table exceeds the chunk limit");
    }

    requireBytes(buffer, offset, colorBytes, "GIF global color table");
    offset += colorBytes;
  }

  return { width, height, imageOffset: offset, hasGlobalColorTable };
};

const skipLocalColorTable = (buffer, offset, packed, { limits, hasGlobalColorTable }) => {
  const hasLocalColorTable = packed >= 128;

  if (hasLocalColorTable) {
    const colorBytes = 3 * 2 ** ((packed % 8) + 1);

    if (colorBytes > limits.maxChunkBytes) {
      fail("CHUNK_LIMIT", "GIF local color table exceeds the chunk limit");
    }

    requireBytes(buffer, offset, colorBytes, "GIF local color table");

    return offset + colorBytes;
  }

  if (!hasGlobalColorTable) {
    fail("MISSING_COLOR_TABLE", "GIF frame has no global or local color table");
  }

  return offset;
};

const readImageDescriptor = (buffer, offset, { width, height, hasGlobalColorTable }, limits) => {
  requireBytes(buffer, offset, 9, "GIF image descriptor");
  const left = buffer.readUInt16LE(offset);
  const top = buffer.readUInt16LE(offset + 2);
  const frameWidth = buffer.readUInt16LE(offset + 4);
  const frameHeight = buffer.readUInt16LE(offset + 6);
  const packed = buffer[offset + 8];

  if (packed % 32 >= 8) {
    fail("INVALID_GIF_DESCRIPTOR", "GIF image descriptor reserved bits must be zero");
  }

  assertCanvas(frameWidth, frameHeight, limits, "GIF frame");

  if (left + frameWidth > width || top + frameHeight > height) {
    fail("FRAME_OUT_OF_BOUNDS", "GIF frame exceeds the logical canvas");
  }

  const imageOffset = skipLocalColorTable(buffer, offset + 9, packed, {
    limits,
    hasGlobalColorTable,
  });

  requireBytes(buffer, imageOffset, 1, "GIF LZW minimum code size");
  const minimumCodeSize = buffer[imageOffset];

  if (minimumCodeSize < 2 || minimumCodeSize > 8) {
    fail("INVALID_GIF_LZW", "GIF LZW minimum code size must be between 2 and 8");
  }

  return imageOffset + 1;
};

const readApplicationHeader = (buffer, start, maxChunkBytes) => {
  let offset = start;
  requireBytes(buffer, offset, 1, "GIF fixed extension length");
  const fixedLength = buffer[offset];
  offset += 1;
  const expected = 11;

  if (fixedLength !== expected) {
    fail("INVALID_GIF_EXTENSION", `GIF extension 0xff must be ${expected} bytes`);
  }

  if (fixedLength > maxChunkBytes) {
    fail("CHUNK_LIMIT", "GIF fixed extension data exceeds the chunk limit");
  }

  requireBytes(buffer, offset, fixedLength, "GIF fixed extension data");
  const identifier = buffer.toString("ascii", offset, offset + 11);
  offset += fixedLength;

  if (identifier !== "NETSCAPE2.0" && identifier !== "ANIMEXTS1.0") {
    fail(
      "HIDDEN_METADATA",
      `GIF application extension ${JSON.stringify(identifier)} is not allowed`,
    );
  }

  return offset;
};

const checkGifEnd = ({ trailerSeen, offset, byteLength, frameCount, pendingFrameDelay }) => {
  if (!trailerSeen) {
    fail("MISSING_GIF_TRAILER", "GIF trailer is missing");
  }

  if (offset !== byteLength) {
    fail("TRAILING_DATA", "GIF contains data after its trailer");
  }

  if (frameCount === 0) {
    fail("MISSING_FRAMES", "GIF contains no image frames");
  }

  if (pendingFrameDelay !== null) {
    fail("DANGLING_GIF_CONTROL", "GIF has a graphic-control extension without a frame");
  }
};

const REJECTED_EXTENSIONS = new Map([
  [0x01, ["UNSUPPORTED_GIF_EXTENSION", "GIF plain-text extensions are not allowed"]],
  [0xfe, ["HIDDEN_METADATA", "GIF comment extensions are not allowed"]],
]);

const readGifExtension = (subBlocks, state, marker) => {
  const { buffer, cursor, limits, countChunk } = subBlocks;

  if (marker !== 0x21) {
    fail("INVALID_GIF_BLOCK", `unexpected GIF block marker 0x${marker.toString(16)}`);
  }

  requireBytes(buffer, cursor.offset, 1, "GIF extension label");
  const label = buffer[cursor.offset];
  cursor.offset += 1;
  countChunk("GIF extension");

  if (label === 0xf9) {
    const { pendingFrameDelay } = state;
    state.pendingFrameDelay = readGraphicControl(buffer, cursor.offset, limits, pendingFrameDelay);
    state.graphicControlCount += 1;
    cursor.offset += 6;

    return;
  }

  if (label === 0xff) {
    cursor.offset = readApplicationHeader(buffer, cursor.offset, limits.maxChunkBytes);

    const extensionData = readGifSubBlocks(subBlocks, "GIF extension data", true);

    state.loopCount = readLoopCount(extensionData, state.loopCount);

    return;
  }

  fail(
    ...(REJECTED_EXTENSIONS.get(label) ?? [
      "INVALID_GIF_EXTENSION",
      `unsupported GIF extension label 0x${label.toString(16)}`,
    ]),
  );
};

const gifBlockReaders = ({ buffer, cursor, limits, canvas }, state) => {
  const countChunk = (context) => {
    state.chunkCount += 1;

    if (state.chunkCount > limits.maxChunks) {
      fail("CHUNK_COUNT_LIMIT", `${context} exceeds the chunk-count limit`);
    }
  };

  const subBlocks = { buffer, cursor, limits, countChunk };

  const readImage = () => {
    if (state.frameCount >= limits.maxFrames) {
      fail("FRAME_LIMIT", "GIF frame count exceeds the configured limit");
    }

    countChunk("GIF image descriptor");
    cursor.offset = readImageDescriptor(buffer, cursor.offset, canvas, limits);
    readGifSubBlocks(subBlocks, "GIF image data");
    state.frameDelaysCentiseconds.push(state.pendingFrameDelay ?? 0);
    state.pendingFrameDelay = null;
    state.frameCount += 1;
  };

  return { readImage, readExtension: (marker) => readGifExtension(subBlocks, state, marker) };
};

export const inspectGif = function inspectGif(buffer, limits) {
  const { width, height, imageOffset, hasGlobalColorTable } = readGifHeader(buffer, limits);
  const cursor = { offset: imageOffset };

  const state = {
    frameCount: 0,
    loopCount: null,
    chunkCount: 0,
    pendingFrameDelay: null,
    graphicControlCount: 0,
    frameDelaysCentiseconds: [],
  };

  let trailerSeen = false;

  const canvas = { width, height, hasGlobalColorTable };
  const { readImage, readExtension } = gifBlockReaders({ buffer, cursor, limits, canvas }, state);

  while (cursor.offset < buffer.length) {
    const marker = buffer[cursor.offset];
    cursor.offset += 1;

    if (marker === 0x3b) {
      trailerSeen = true;
      break;
    }

    if (marker === 0x2c) {
      readImage();
    } else {
      readExtension(marker);
    }
  }

  const { frameCount, loopCount, pendingFrameDelay, graphicControlCount, frameDelaysCentiseconds } =
    state;

  checkGifEnd({
    trailerSeen,
    offset: cursor.offset,
    byteLength: buffer.length,
    frameCount,
    pendingFrameDelay,
  });

  return result(
    "gif",
    { width, height },
    { frameCount, loopCount },
    {
      graphicControlCount,
      frameDelaysCentiseconds,
      durationCentiseconds: frameDelaysCentiseconds.reduce((total, delay) => total + delay, 0),
    },
  );
};
