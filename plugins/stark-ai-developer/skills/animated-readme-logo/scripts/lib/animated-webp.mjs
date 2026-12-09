import { checkRiffHeader, readExtendedHeader } from "./animated-webp-header.mjs";
import { finishWebp } from "./animated-webp-result.mjs";
import { assertCanvas, fail, requireBytes } from "./animated-image-checks.mjs";

const uint24Le = function uint24Le(buffer, offset) {
  return buffer.readUIntLE(offset, 3);
};

const parseVp8Dimensions = function parseVp8Dimensions(data, context) {
  if (data.length < 10 || data[0] % 2 !== 0) {
    fail("INVALID_VP8", `${context} VP8 key-frame header is invalid`);
  }

  if (data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) {
    fail("INVALID_VP8", `${context} VP8 start code is invalid`);
  }

  return {
    width: data.readUInt16LE(6) % 16_384,
    height: data.readUInt16LE(8) % 16_384,
  };
};

const parseVp8lDimensions = function parseVp8lDimensions(data, context) {
  if (data.length < 5 || data[0] !== 0x2f) {
    fail("INVALID_VP8L", `${context} VP8L header is invalid`);
  }

  const bits = data.readUInt32LE(1);

  if (Math.floor(bits / 2 ** 29) !== 0) {
    fail("INVALID_VP8L", `${context} VP8L version must be zero`);
  }

  return {
    width: (bits % 16_384) + 1,
    height: (Math.floor(bits / 16_384) % 16_384) + 1,
  };
};

const applyFrameChunk = (type, payload, state) => {
  if (type === "ALPH") {
    if ([state.alphaSeen, state.imageDimensions].some(Boolean)) {
      fail("WEBP_FRAME_ORDER", "WebP ALPH must precede one frame image");
    }

    state.alphaSeen = true;
  } else if (type === "VP8 ") {
    if (state.imageDimensions) {
      fail("MULTIPLE_FRAME_IMAGES", "WebP frame contains multiple image chunks");
    }

    state.imageDimensions = parseVp8Dimensions(payload, "WebP frame");
  } else if (type === "VP8L") {
    if ([state.imageDimensions, state.alphaSeen].some(Boolean)) {
      fail("WEBP_FRAME_ORDER", "WebP lossless frame cannot follow ALPH or another image");
    }

    state.imageDimensions = parseVp8lDimensions(payload, "WebP frame");
  } else {
    fail("INVALID_WEBP_FRAME_CHUNK", `unsupported WebP frame child chunk ${JSON.stringify(type)}`);
  }
};

const parseWebpFramePayload = function parseWebpFramePayload(data, frame, limits, countChunk) {
  let offset = 16;
  const state = { imageDimensions: null, alphaSeen: false };

  while (offset < data.length) {
    const {
      type,
      data: payload,
      nextOffset,
    } = readWebpChunk(data, offset, limits.maxChunkBytes, FRAME_CHUNK);

    countChunk("WebP ANMF child chunk");

    applyFrameChunk(type, payload, state);
    offset = nextOffset;
  }

  const { imageDimensions } = state;

  if (!imageDimensions) {
    fail("MISSING_FRAME_IMAGE", "WebP ANMF contains no VP8 or VP8L image");
  }

  assertCanvas(imageDimensions.width, imageDimensions.height, limits, "WebP frame bitstream");

  if (imageDimensions.width !== frame.width || imageDimensions.height !== frame.height) {
    fail("FRAME_DIMENSION_MISMATCH", "WebP ANMF and frame bitstream dimensions differ");
  }
};

const TOP_LEVEL_CHUNK = { suffix: "", context: "WebP chunk", checkType: true };
const FRAME_CHUNK = { suffix: " child", context: "WebP ANMF child chunk", checkType: false };

const readWebpChunk = (buffer, offset, maxChunkBytes, { suffix, context, checkType }) => {
  requireBytes(buffer, offset, 8, context);
  const type = buffer.toString("ascii", offset, offset + 4);
  const length = buffer.readUInt32LE(offset + 4);

  if (checkType && !/^[A-Z0-9 ]{4}$/u.test(type)) {
    fail("INVALID_WEBP_CHUNK", `invalid WebP chunk type ${JSON.stringify(type)}`);
  }

  if (length > maxChunkBytes) {
    fail("CHUNK_LIMIT", `WebP ${type}${suffix} chunk exceeds the limit`);
  }

  const padding = length % 2;
  const paddedLength = length + padding;
  requireBytes(buffer, offset + 8, paddedLength, `WebP ${type}${suffix} chunk`);

  if (padding !== 0 && buffer[offset + 8 + length] !== 0) {
    fail("INVALID_WEBP_PADDING", `WebP ${type}${suffix} padding byte must be zero`);
  }

  const data = buffer.subarray(offset + 8, offset + 8 + length);

  return { type, length, data, nextOffset: offset + 8 + paddedLength };
};

const inspectFrame = (data, { width, height }, limits, countChunk) => {
  const x = uint24Le(data, 0) * 2;
  const y = uint24Le(data, 3) * 2;
  const frameWidth = uint24Le(data, 6) + 1;
  const frameHeight = uint24Le(data, 9) + 1;

  if (data.readUInt8(15) >= 4) {
    fail("INVALID_ANMF", "WebP ANMF reserved flag bits must be zero");
  }

  assertCanvas(frameWidth, frameHeight, limits, "WebP frame");

  if (x + frameWidth > width || y + frameHeight > height) {
    fail("FRAME_OUT_OF_BOUNDS", "WebP frame exceeds its canvas");
  }

  parseWebpFramePayload(data, { width: frameWidth, height: frameHeight }, limits, countChunk);
};

const CHUNK_HANDLERS = {
  VP8X({ data }, state, { limits, chunkCount }) {
    Object.assign(
      state,
      readExtendedHeader(data, { extended: state.extended, chunkCount }, limits),
    );
    state.extended = true;
  },

  ANIM({ length, data }, state) {
    if (
      !state.extended ||
      !state.animationFlag ||
      state.animSeen ||
      state.frameCount > 0 ||
      length !== 6
    ) {
      fail("INVALID_ANIM", "WebP ANIM requires one animation VP8X and must precede frames");
    }

    state.animSeen = true;
    state.loopCount = data.readUInt16LE(4);
  },

  ANMF({ length, data }, state, { limits, countChunk }) {
    if (!state.animSeen || length < 24) {
      fail("INVALID_ANMF", "WebP ANMF requires ANIM and frame data");
    }

    if (state.frameCount >= limits.maxFrames) {
      fail("FRAME_LIMIT", "WebP frame count exceeds the limit");
    }

    inspectFrame(data, { width: state.width, height: state.height }, limits, countChunk);
    state.frameCount += 1;
  },

  readStaticImage({ type, data }, state, { limits }) {
    if (state.staticDimensions || state.animSeen) {
      fail("MULTIPLE_WEBP_IMAGES", "WebP contains unexpected image chunks");
    }

    state.staticDimensions =
      type === "VP8 " ? parseVp8Dimensions(data, "WebP") : parseVp8lDimensions(data, "WebP");

    if (type === "VP8L" && state.topLevelAlpha) {
      fail("WEBP_IMAGE_ORDER", "WebP ALPH cannot precede a lossless VP8L image");
    }

    assertCanvas(state.staticDimensions.width, state.staticDimensions.height, limits, "WebP image");
  },

  ALPH(_chunk, state) {
    if (!state.extended || state.animationFlag || state.topLevelAlpha || state.staticDimensions) {
      fail("WEBP_IMAGE_ORDER", "WebP ALPH must precede one extended static VP8 image");
    }

    state.topLevelAlpha = true;
  },
};

const TOP_LEVEL_HANDLERS = Object.assign(Object.create(null), {
  VP8X: CHUNK_HANDLERS.VP8X,
  ANIM: CHUNK_HANDLERS.ANIM,
  ANMF: CHUNK_HANDLERS.ANMF,
  "VP8 ": CHUNK_HANDLERS.readStaticImage,
  VP8L: CHUNK_HANDLERS.readStaticImage,
  ALPH: CHUNK_HANDLERS.ALPH,
});

export const inspectWebp = function inspectWebp(buffer, limits) {
  checkRiffHeader(buffer);

  let offset = 12;
  let chunkCount = 0;

  const state = {
    width: undefined,
    height: undefined,
    extended: false,
    animationFlag: false,
    animSeen: false,
    loopCount: null,
    frameCount: 0,
    staticDimensions: null,
    topLevelAlpha: false,
  };

  const countChunk = (context) => {
    chunkCount += 1;

    if (chunkCount > limits.maxChunks) {
      fail("CHUNK_COUNT_LIMIT", `${context} exceeds the chunk limit`);
    }
  };

  while (offset < buffer.length) {
    const chunk = readWebpChunk(buffer, offset, limits.maxChunkBytes, TOP_LEVEL_CHUNK);
    const { type } = chunk;
    offset = chunk.nextOffset;
    countChunk("WebP");

    const read = TOP_LEVEL_HANDLERS[type];

    if (read) {
      read(chunk, state, { limits, countChunk, chunkCount });

      continue;
    }

    if (["ICCP", "EXIF", "XMP "].includes(type)) {
      fail("HIDDEN_METADATA", `WebP metadata chunk ${type.trim()} is not allowed`);
    }

    fail("UNKNOWN_WEBP_CHUNK", `unsupported WebP chunk ${JSON.stringify(type)}`);
  }

  return finishWebp(state);
};
