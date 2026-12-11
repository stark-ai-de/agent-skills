import { crc32 } from "node:zlib";

import { parsePngHeader } from "./visual-png-header.mjs";
import { parsePngPalette, parsePngTransparency } from "./visual-png-palette.mjs";

const readChunk = (buffer, offset) => {
  const length = buffer.readUInt32BE(offset);
  const typeBytes = buffer.subarray(offset + 4, offset + 8);
  const type = typeBytes.toString("ascii");
  const dataStart = offset + 8;
  const dataEnd = dataStart + length;

  if (dataEnd + 4 > buffer.length) {
    throw new Error("truncated PNG chunk");
  }

  const data = buffer.subarray(dataStart, dataEnd);

  if (!/^[A-Za-z]{2}[A-Z][A-Za-z]$/u.test(type)) {
    throw new Error("invalid PNG chunk type");
  }

  if (buffer.readUInt32BE(dataEnd) !== crc32(data, crc32(typeBytes))) {
    throw new Error(`invalid PNG ${type} chunk CRC`);
  }

  return { data, type, nextOffset: dataEnd + 4 };
};

const readHeaderChunk = (state, data) => {
  if (state.header) {
    throw new Error("PNG contains multiple IHDR chunks");
  }

  state.header = parsePngHeader(data);
};

const readImageDataChunk = (state, data) => {
  if (state.header.colorType === 3 && !state.seenPlte) {
    throw new Error("indexed PNG is missing PLTE before IDAT");
  }

  state.idatChunks.push(data);
};

const validateEndChunk = (state, data) => {
  if (data.length !== 0) {
    throw new Error("invalid PNG IEND length");
  }

  if (state.idatChunks.length === 0) {
    throw new Error("PNG IEND encountered before IDAT");
  }
};

const visitChunk = (state, { type, data }) => {
  switch (type) {
    case "IHDR": {
      readHeaderChunk(state, data);
      break;
    }

    case "PLTE": {
      parsePngPalette(state, data);
      state.seenPlte = true;
      break;
    }

    case "IDAT": {
      readImageDataChunk(state, data);
      break;
    }

    case "tRNS": {
      parsePngTransparency(state, data);
      state.seenTrns = true;
      break;
    }

    case "IEND": {
      validateEndChunk(state, data);
      state.seenIend = true;
      break;
    }

    default: {
      if (/^[A-Z]/u.test(type)) {
        throw new Error(`unsupported critical PNG chunk ${type}`);
      }
    }
  }
};

const validateChunkOrder = (state, type) => {
  if (!state.header && type !== "IHDR") {
    throw new Error("PNG IHDR must be the first chunk");
  }

  if (state.idatChunks.length > 0 && type !== "IDAT" && type !== "IEND") {
    state.endedIdat = true;
  }

  if (state.endedIdat && type === "IDAT") {
    throw new Error("PNG IDAT chunks must be consecutive");
  }
};

const validateCompleteImage = (state, offset, length) => {
  if (!state.header) {
    throw new Error("PNG missing IHDR");
  }

  if (state.idatChunks.length === 0) {
    throw new Error("PNG missing IDAT data");
  }

  if (!state.seenIend) {
    throw new Error("PNG missing IEND");
  }

  if (offset !== length) {
    throw new Error("PNG contains trailing data after IEND");
  }
};

export const parsePngChunks = (buffer) => {
  const state = {
    header: null,
    transparency: {},
    idatChunks: [],
    seenPlte: false,
    seenTrns: false,
    endedIdat: false,
    seenIend: false,
  };

  let offset = 8;

  while (offset + 12 <= buffer.length && !state.seenIend) {
    const chunk = readChunk(buffer, offset);

    validateChunkOrder(state, chunk.type);
    visitChunk(state, chunk);
    offset = chunk.nextOffset;
  }

  validateCompleteImage(state, offset, buffer.length);

  return { header: state.header, transparency: state.transparency, idatChunks: state.idatChunks };
};
