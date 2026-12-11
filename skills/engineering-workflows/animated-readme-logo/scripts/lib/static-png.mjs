import { readFileSync, writeFileSync } from "node:fs";
import { fail } from "./export-errors.mjs";

const PNG_SIGNATURE = "89504e470d0a1a0a";

const ALLOWED_CHUNKS = new Set([
  "IHDR",
  "PLTE",
  "tRNS",
  "cHRM",
  "gAMA",
  "sBIT",
  "sRGB",
  "IDAT",
  "IEND",
]);

const readChunk = function readChunk(png, offset) {
  if (offset + 12 > png.length) {
    fail("INVALID_STATIC_PNG", "PNG chunk is truncated");
  }

  const length = png.readUInt32BE(offset);
  const end = offset + 12 + length;

  if (end > png.length) {
    fail("INVALID_STATIC_PNG", "PNG chunk exceeds file bounds");
  }

  const type = png.toString("ascii", offset + 4, offset + 8);

  return { length, end, type };
};

const headerHasTransparency = function headerHasTransparency(png, { type, length }, width, height) {
  if (type !== "IHDR" || length !== 13) {
    fail("INVALID_STATIC_PNG", "PNG must begin with a valid IHDR chunk");
  }

  if (png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) {
    fail("INVALID_STATIC_PNG", `PNG dimensions must be ${width} by ${height}`);
  }

  return [4, 6].includes(png.readUInt8(25));
};

const retainChunk = function retainChunk(kept, png, offset, { type, end }) {
  if (ALLOWED_CHUNKS.has(type)) {
    kept.push(png.subarray(offset, end));
  } else if (type.charAt(0) === type.charAt(0).toUpperCase()) {
    fail("INVALID_STATIC_PNG", `PNG contains unknown critical chunk ${type}`);
  }
};

const gatherChunks = function gatherChunks(png, width, height) {
  const kept = [png.subarray(0, 8)];
  let hasTransparency = false;
  let chunks = 0;
  let offset = 8;

  while (offset < png.length) {
    const chunk = readChunk(png, offset);
    chunks += 1;

    if (chunks > 10_000) {
      fail("INVALID_STATIC_PNG", "PNG contains too many chunks");
    }

    if (chunks === 1) {
      hasTransparency = headerHasTransparency(png, chunk, width, height);
    }

    hasTransparency ||= chunk.type === "tRNS";
    retainChunk(kept, png, offset, chunk);
    offset = chunk.end;

    if (chunk.type === "IEND") {
      if (offset !== png.length) {
        break;
      }

      return { kept, hasTransparency };
    }
  }

  fail("INVALID_STATIC_PNG", "PNG has a missing IEND chunk or trailing data");
};

export const sanitizeAndValidatePng = function sanitizeAndValidatePng(
  file,
  width,
  height,
  preserveTransparency,
) {
  const png = readFileSync(file);

  if (png.length < 33 || png.toString("hex", 0, 8) !== PNG_SIGNATURE) {
    fail("INVALID_STATIC_PNG", "rasterized static output is not a valid PNG");
  }

  const { kept, hasTransparency } = gatherChunks(png, width, height);

  if (preserveTransparency && !hasTransparency) {
    fail("INVALID_STATIC_PNG", "PNG does not retain an alpha channel or transparency table");
  }

  writeFileSync(file, Buffer.concat(kept));
};
