import fs from "node:fs";
import zlib from "node:zlib";
import {
  descriptorDigest,
  invalidArtifact,
  MAX_RENDER_ARTIFACT_BYTES,
  openArtifact,
  validatedArtifactIdentity,
} from "./render-artifact-file.mjs";

import { applyPngChunk, createPngState, PNG_SIGNATURE } from "./render-png-chunks.mjs";

const IO_BUFFER_BYTES = 64 * 1024;

const MAX_PNG_DECODED_BYTES = 256 * 1024 * 1024;

const MAX_PNG_CHUNKS = 100_000;

const PNG_CHANNELS = new Map([
  [0, 1],
  [2, 3],
  [3, 1],
  [4, 2],
  [6, 4],
]);

const readExact = function readExact(handle, position, length) {
  if (Buffer.isBuffer(handle)) {
    if (position + length > handle.length) {
      throw new Error("unexpected end of artifact");
    }

    return handle.subarray(position, position + length);
  }

  const buffer = Buffer.alloc(length);
  let offset = 0;

  while (offset < length) {
    const bytesRead = fs.readSync(handle, buffer, offset, length - offset, position + offset);

    if (bytesRead === 0) {
      throw new Error("unexpected end of artifact");
    }

    offset += bytesRead;
  }

  return buffer;
};

const pngChunkCrc = function pngChunkCrc(handle, type, { dataPosition, length }, scratch) {
  if (Buffer.isBuffer(handle)) {
    return zlib.crc32(handle.subarray(dataPosition, dataPosition + length), zlib.crc32(type));
  }

  let crc = zlib.crc32(type);
  let position = dataPosition;
  let remaining = length;

  while (remaining > 0) {
    const requested = Math.min(remaining, scratch.length);
    const bytesRead = fs.readSync(handle, scratch, 0, requested, position);

    if (bytesRead === 0) {
      throw new Error("unexpected end of PNG chunk");
    }

    crc = zlib.crc32(scratch.subarray(0, bytesRead), crc);
    position += bytesRead;
    remaining -= bytesRead;
  }

  return crc;
};

export const validatePngPixels = function validatePngPixels(
  { width, height, bitDepth, colorType, idatChunks },
  maxDecodedBytes,
) {
  const channels = PNG_CHANNELS.get(colorType);
  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
  const expectedLength = height * (rowBytes + 1);

  if (!Number.isSafeInteger(expectedLength) || expectedLength > maxDecodedBytes) {
    invalidArtifact("PNG", "decoded data exceeds the validation limit");
  }

  const compressed = Buffer.concat(idatChunks);
  let inflated;

  try {
    inflated = zlib.inflateSync(compressed, {
      info: true,
      maxOutputLength: expectedLength + 1,
    });
  } catch {
    invalidArtifact("PNG", "compressed pixel data is invalid or exceeds its scanline layout");
  }

  if (inflated.engine.bytesWritten !== compressed.length) {
    invalidArtifact("PNG", "IDAT contains an incomplete or trailing zlib stream");
  }

  if (inflated.buffer.length !== expectedLength) {
    invalidArtifact("PNG", "decoded data does not match its scanline layout");
  }

  for (let row = 0; row < height; row += 1) {
    if (inflated.buffer[row * (rowBytes + 1)] > 4) {
      invalidArtifact("PNG", "decoded data contains an invalid scanline filter");
    }
  }
};

const validateSignature = function validateSignature(handle, size) {
  if (size > MAX_RENDER_ARTIFACT_BYTES) {
    invalidArtifact("PNG", "file exceeds size limit");
  }

  if (size < 45) {
    invalidArtifact("PNG", "file is too short");
  }

  if (!readExact(handle, 0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    invalidArtifact("PNG", "signature mismatch");
  }
};

const readChunk = function readChunk(handle, position, size, scratch) {
  if (size - position < 12) {
    invalidArtifact("PNG", "truncated chunk header");
  }

  const chunkHeader = readExact(handle, position, 8);
  const length = chunkHeader.readUInt32BE(0);
  const typeBytes = chunkHeader.subarray(4, 8);
  const type = typeBytes.toString("ascii");

  if (!/^[A-Za-z]{2}[A-Z][A-Za-z]$/u.test(type)) {
    invalidArtifact("PNG", "invalid chunk type");
  }

  const dataPosition = position + 8;
  const dataEnd = dataPosition + length;
  const chunkEnd = dataEnd + 4;

  if (chunkEnd > size) {
    invalidArtifact("PNG", `${type} chunk exceeds file bounds`);
  }

  const expectedCrc = readExact(handle, dataEnd, 4).readUInt32BE(0);
  const actualCrc = pngChunkCrc(handle, typeBytes, { dataPosition, length }, scratch);

  if (expectedCrc !== actualCrc) {
    invalidArtifact("PNG", `${type} chunk CRC mismatch`);
  }

  return { type, length, dataPosition, chunkEnd };
};

const readPng = function readPng(handle, size, maxChunks) {
  validateSignature(handle, size);

  const scratch = Buffer.isBuffer(handle) ? null : Buffer.alloc(IO_BUFFER_BYTES);

  const state = createPngState();

  let position = PNG_SIGNATURE.length;
  let chunkCount = 0;

  while (position < size && !state.seenIend) {
    chunkCount += 1;

    if (chunkCount > maxChunks) {
      invalidArtifact("PNG", "chunk count exceeds limit");
    }

    const chunk = readChunk(handle, position, size, scratch);

    if (chunkCount === 1 && chunk.type !== "IHDR") {
      invalidArtifact("PNG", "IHDR is not first");
    }

    applyPngChunk(state, chunk, size, () => readExact(handle, chunk.dataPosition, chunk.length));

    position = chunk.chunkEnd;
  }

  return state;
};

export const validatePngBuffer = function validatePngBuffer(
  data,
  { maxDimension, maxDecodedBytes },
) {
  try {
    const { header, seenIdat, seenIend, idatChunks } = readPng(data, data.length, Infinity);

    if (
      !header ||
      !seenIdat ||
      !seenIend ||
      header.width > maxDimension ||
      header.height > maxDimension
    ) {
      return false;
    }

    validatePngPixels({ ...header, idatChunks }, maxDecodedBytes);

    return true;
  } catch {
    return false;
  }
};

export const validatePng = function validatePng(file, options) {
  const { handle, stat } = openArtifact(file, "PNG");

  try {
    const { header, seenIdat, seenIend, idatChunks } = readPng(handle, stat.size, MAX_PNG_CHUNKS);

    if (!header || !seenIdat || !seenIend) {
      invalidArtifact("PNG", "required IHDR, IDAT, or IEND chunk is missing");
    }

    validatePngPixels({ ...header, idatChunks }, MAX_PNG_DECODED_BYTES);

    const digest = descriptorDigest(handle, stat.size, "PNG");

    const identity = validatedArtifactIdentity(file, "PNG", { handle, stat }, digest);

    return options?.includeDimensions
      ? { ...identity, width: header.width, height: header.height }
      : identity;
  } finally {
    fs.closeSync(handle);
  }
};
