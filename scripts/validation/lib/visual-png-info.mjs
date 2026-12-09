import fs from "node:fs";

import { parsePngChunks } from "./visual-png-chunks.mjs";
import { decodePngPixels } from "./visual-png-pixels.mjs";

const MAX_PNG_FILE_BYTES = 64 * 1024 * 1024;

export const decodedPngInfo = (file) => {
  const { size: fileSize } = fs.statSync(file);

  if (fileSize > MAX_PNG_FILE_BYTES) {
    throw new Error(`PNG exceeds ${MAX_PNG_FILE_BYTES} byte validation limit`);
  }

  const buffer = fs.readFileSync(file);

  if (buffer.length < 33 || buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error("not a PNG file");
  }

  const image = parsePngChunks(buffer);
  const { width, height, bitDepth, colorType } = image.header;

  return { width, height, bitDepth, colorType, size: buffer.length, ...decodePngPixels(image) };
};
