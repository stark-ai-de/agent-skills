import { checkFrameOrder, checkFrameBounds } from "./animated-png-frame.mjs";
import { checkPngSignature, readPngChunk } from "./animated-png-chunk.mjs";
import { assertCanvas, fail, result } from "./animated-image-checks.mjs";

const PNG_BIT_DEPTHS = new Map([
  [0, new Set([1, 2, 4, 8, 16])],
  [2, new Set([8, 16])],
  [3, new Set([1, 2, 4, 8])],
  [4, new Set([8, 16])],
  [6, new Set([8, 16])],
]);

const readPngHeader = (data, limits) => {
  const width = data.readUInt32BE(0);
  const height = data.readUInt32BE(4);
  assertCanvas(width, height, limits, "PNG canvas");
  const [bitDepth, colorType] = data.subarray(8, 10);

  if (!PNG_BIT_DEPTHS.get(colorType)?.has(bitDepth)) {
    fail("INVALID_IHDR", "PNG bit-depth and color-type combination is invalid");
  }

  if (data[10] !== 0 || data[11] !== 0 || ![0, 1].includes(data[12])) {
    fail("INVALID_IHDR", "PNG compression, filter, or interlace method is invalid");
  }

  return { width, height, bitDepth, colorType };
};

const checkPalette = (length, { seenPlte, seenIdat, colorType, bitDepth }) => {
  if ([seenPlte, seenIdat, length === 0, length % 3 !== 0, length > 768].some(Boolean)) {
    fail("INVALID_PLTE", "PNG PLTE must appear once before IDAT with 1 to 256 RGB entries");
  }

  if ([0, 4].includes(colorType)) {
    fail("INVALID_PLTE", "PNG grayscale color types must not contain PLTE");
  }

  if (colorType === 3 && length / 3 > 2 ** bitDepth) {
    fail("INVALID_PLTE", "indexed PNG PLTE has more entries than its bit depth permits");
  }
};

const checkTransparency = (length, { seenTrns, seenIdat, colorType, seenPlte, paletteEntries }) => {
  if ([seenTrns, seenIdat].some(Boolean)) {
    fail("INVALID_TRNS", "PNG tRNS must appear at most once before IDAT");
  }

  if ([colorType === 0, length !== 2].every(Boolean)) {
    fail("INVALID_TRNS", "grayscale PNG tRNS must contain one sample");
  }

  if (colorType === 2 && length !== 6) {
    fail("INVALID_TRNS", "truecolor PNG tRNS must contain three samples");
  }

  if (colorType === 3 && [!seenPlte, length === 0, length > paletteEntries].some(Boolean)) {
    fail("INVALID_TRNS", "indexed PNG tRNS must follow PLTE and fit its palette");
  }

  if ([4, 6].includes(colorType)) {
    fail("INVALID_TRNS", "PNG color types with alpha must not contain tRNS");
  }
};

const finishPng = ({
  width,
  height,
  seenIhdr,
  seenIend,
  seenActl,
  frameCount,
  animationFrameTotal,
  loopCount,
}) => {
  if (!seenIhdr || !seenIend) {
    fail("INCOMPLETE_PNG", "PNG is missing IHDR or IEND");
  }

  if (seenActl) {
    if (frameCount === 0 || frameCount !== animationFrameTotal) {
      fail("APNG_FRAME_COUNT", "APNG fcTL count does not match acTL");
    }

    return result("apng", { width, height }, { frameCount, loopCount });
  }

  if (frameCount > 0) {
    fail("APNG_CONTROL_WITHOUT_ACTL", "APNG frame control appears without acTL");
  }

  return result("png", { width, height }, { frameCount: 1, loopCount: null });
};

const checkAncillaryChunk = (type) => {
  if (type[0] === type[0].toUpperCase()) {
    fail("UNKNOWN_CRITICAL_CHUNK", `unsupported critical PNG chunk ${type}`);
  }

  if (["eXIf", "iCCP", "iTXt", "tEXt", "tIME", "zTXt"].includes(type)) {
    fail("HIDDEN_METADATA", `PNG metadata chunk ${type} is not allowed`);
  }

  if (!["cHRM", "gAMA", "sBIT", "sRGB"].includes(type)) {
    fail("UNSUPPORTED_ANCILLARY_CHUNK", `unsupported PNG ancillary chunk ${type}`);
  }
};

const PNG_CHUNK_HANDLERS = new Map(
  Object.entries({
    IHDR({ length, data }, state, { limits }) {
      if (state.seenIhdr || length !== 13) {
        fail("INVALID_IHDR", "PNG must contain one 13-byte IHDR");
      }

      Object.assign(state, readPngHeader(data, limits));
      state.seenIhdr = true;
    },

    PLTE({ length }, state) {
      checkPalette(length, {
        seenPlte: state.seenPlte,
        seenIdat: state.seenIdat,
        colorType: state.colorType,
        bitDepth: state.bitDepth,
      });

      state.paletteEntries = length / 3;
      state.seenPlte = true;
    },

    tRNS({ length }, state) {
      checkTransparency(length, {
        seenTrns: state.seenTrns,
        seenIdat: state.seenIdat,
        colorType: state.colorType,
        seenPlte: state.seenPlte,
        paletteEntries: state.paletteEntries,
      });

      state.seenTrns = true;
    },

    acTL({ length, data }, state, { limits }) {
      if (state.seenActl || state.seenIdat || length !== 8) {
        fail("INVALID_ACTL", "APNG acTL must appear once before IDAT and be 8 bytes");
      }

      state.seenActl = true;
      state.animationFrameTotal = data.readUInt32BE(0);
      state.loopCount = data.readUInt32BE(4);

      if (state.animationFrameTotal === 0) {
        fail("INVALID_ACTL", "APNG frame count must be positive");
      }

      if (state.animationFrameTotal > limits.maxFrames) {
        fail("FRAME_LIMIT", "APNG declared frame count exceeds the configured limit");
      }
    },

    fcTL({ data }, state, { limits }) {
      checkFrameOrder(
        data,
        {
          seenActl: state.seenActl,
          frameCount: state.frameCount,
          currentFrameHasData: state.currentFrameHasData,
          expectedSequence: state.expectedSequence,
        },
        limits,
      );
      state.expectedSequence += 1;
      checkFrameBounds(
        data,
        {
          width: state.width,
          height: state.height,
          frameCount: state.frameCount,
          seenIdat: state.seenIdat,
        },
        limits,
      );

      state.frameCount += 1;
      state.currentFrameHasData = false;
      state.currentFrameDataKind = state.seenIdat ? "fdat" : "idat";
    },

    IDAT({ length }, state) {
      if (length === 0) {
        fail("INVALID_IDAT", "PNG IDAT chunk must not be empty");
      }

      if (state.idatClosed) {
        fail("PNG_ORDER", "PNG IDAT chunks must be consecutive");
      }

      if (state.colorType === 3 && !state.seenPlte) {
        fail("MISSING_PLTE", "indexed PNG requires PLTE before IDAT");
      }

      if (state.frameCount > 0 && state.currentFrameDataKind !== "idat") {
        fail("PNG_ORDER", "APNG IDAT data is only valid for the controlled default frame");
      }

      state.seenIdat = true;

      if (state.currentFrameDataKind === "idat") {
        state.currentFrameHasData = true;
      }
    },

    fdAT({ length, data }, state) {
      if (
        !state.seenActl ||
        !state.seenIdat ||
        state.frameCount === 0 ||
        state.currentFrameDataKind !== "fdat" ||
        length < 5
      ) {
        fail("INVALID_FDAT", "APNG fdAT requires prior IDAT data and a subsequent frame control");
      }

      const sequence = data.readUInt32BE(0);

      if (sequence !== state.expectedSequence) {
        fail("APNG_SEQUENCE", "APNG sequence numbers are not contiguous");
      }

      state.expectedSequence += 1;
      state.currentFrameHasData = true;
    },

    IEND({ length, nextOffset }, state, { byteLength }) {
      if (length !== 0 || !state.seenIdat) {
        fail("INVALID_IEND", "PNG IEND is invalid or IDAT is missing");
      }

      if (state.frameCount > 0 && !state.currentFrameHasData) {
        fail("MISSING_FRAME_DATA", "APNG final frame has no IDAT or fdAT data");
      }

      state.seenIend = true;

      if (nextOffset !== byteLength) {
        fail("TRAILING_DATA", "PNG contains data after IEND");
      }
    },
  }),
);

const checkChunkOrder = (type, state, chunkCount, maxChunks) => {
  if (chunkCount > maxChunks) {
    fail("CHUNK_COUNT_LIMIT", "PNG chunk count exceeds the configured limit");
  }

  if (!state.seenIhdr && type !== "IHDR") {
    fail("PNG_ORDER", "IHDR must be the first PNG chunk");
  }

  if (state.seenIend) {
    fail("TRAILING_DATA", "PNG contains chunks after IEND");
  }

  if (state.seenIdat && type !== "IDAT") {
    state.idatClosed = true;
  }
};

export const inspectPng = function inspectPng(buffer, limits) {
  checkPngSignature(buffer);

  let offset = 8;
  let chunkCount = 0;

  const state = {
    width: undefined,
    height: undefined,
    bitDepth: undefined,
    colorType: undefined,
    seenIhdr: false,
    seenPlte: false,
    seenTrns: false,
    paletteEntries: 0,
    seenIdat: false,
    idatClosed: false,
    seenIend: false,
    seenActl: false,
    animationFrameTotal: null,
    loopCount: null,
    frameCount: 0,
    expectedSequence: 0,
    currentFrameHasData: false,
    currentFrameDataKind: null,
  };

  while (offset < buffer.length) {
    const chunk = readPngChunk(buffer, offset, limits.maxChunkBytes);
    const { type, nextOffset } = chunk;
    offset = nextOffset;
    chunkCount += 1;

    checkChunkOrder(type, state, chunkCount, limits.maxChunks);

    const handle = PNG_CHUNK_HANDLERS.get(type);

    if (handle) {
      handle(chunk, state, { limits, byteLength: buffer.length });

      if (state.seenIend) {
        break;
      }

      continue;
    }

    checkAncillaryChunk(type);
  }

  return finishPng(state);
};
