import { invalidArtifact } from "./render-artifact-file.mjs";

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const createPngState = function createPngState() {
  return {
    header: null,
    seenPlte: false,
    seenIdat: false,
    idatEnded: false,
    seenIend: false,
    idatChunks: [],
  };
};

const PNG_BIT_DEPTHS = new Map([
  [0, new Set([1, 2, 4, 8, 16])],
  [2, new Set([8, 16])],
  [3, new Set([1, 2, 4, 8])],
  [4, new Set([8, 16])],
  [6, new Set([8, 16])],
]);

const readHeader = function readHeader(ihdr) {
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const bitDepth = ihdr.readUInt8(8);
  const colorType = ihdr.readUInt8(9);

  if (width === 0 || height === 0) {
    invalidArtifact("PNG", "width and height must be positive");
  }

  if (!PNG_BIT_DEPTHS.get(colorType)?.has(bitDepth)) {
    invalidArtifact("PNG", "invalid bit-depth/color-type combination");
  }

  if (ihdr[10] !== 0 || ihdr[11] !== 0) {
    invalidArtifact("PNG", "unsupported compression or filter method");
  }

  if (ihdr[12] !== 0) {
    invalidArtifact("PNG", "interlacing is unsupported");
  }

  return { width, height, bitDepth, colorType };
};

const applyPalette = function applyPalette(state, length) {
  const { bitDepth, colorType } = state.header;
  const entries = length / 3;
  const maxEntries = colorType === 3 ? 2 ** bitDepth : 256;

  if (
    state.seenPlte ||
    state.seenIdat ||
    [0, 4].includes(colorType) ||
    length === 0 ||
    length % 3 !== 0 ||
    entries > maxEntries
  ) {
    invalidArtifact("PNG", "invalid PLTE chunk");
  }

  state.seenPlte = true;
};

const applyData = function applyData(state, readData) {
  if (!state.header || state.idatEnded || (state.header.colorType === 3 && !state.seenPlte)) {
    invalidArtifact("PNG", "invalid IDAT ordering");
  }

  state.seenIdat = true;
  state.idatChunks.push(readData());
};

const applyEnd = function applyEnd(state, chunk, size) {
  if (!state.header || !state.seenIdat || chunk.length !== 0) {
    invalidArtifact("PNG", "IEND requires IHDR, IDAT, and zero length");
  }

  if (chunk.chunkEnd !== size) {
    invalidArtifact("PNG", "IEND is not final");
  }

  state.seenIend = true;
};

export const applyPngChunk = function applyPngChunk(state, chunk, size, readData) {
  const { type, length } = chunk;

  if (type === "IHDR") {
    if (state.header || length !== 13) {
      invalidArtifact("PNG", "invalid IHDR placement or length");
    }

    state.header = readHeader(readData());

    return;
  }

  if (type === "PLTE") {
    applyPalette(state, length);

    return;
  }

  if (type === "IDAT") {
    applyData(state, readData);

    return;
  }

  if (type === "IEND") {
    applyEnd(state, chunk, size);

    return;
  }

  if (/^[A-Z]/u.test(type)) {
    invalidArtifact("PNG", `unsupported critical chunk ${type}`);
  }

  state.idatEnded = state.seenIdat;
};
