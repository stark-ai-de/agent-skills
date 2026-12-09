import { inflateSync } from "node:zlib";

import { pngChannels } from "./visual-png-color.mjs";

const MAX_PNG_DECODED_BYTES = 256 * 1024 * 1024;

const ADAM7_PASSES = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

const passSize = (canvasSize, start, step) => Math.max(0, Math.ceil((canvasSize - start) / step));

const imagePasses = ({ width, height, interlaceMethod }, bitsPerPixel) => {
  const definitions = interlaceMethod === 0 ? [[0, 0, 1, 1]] : ADAM7_PASSES;

  return definitions
    .map(([startX, startY, stepX, stepY]) => {
      const passWidth = passSize(width, startX, stepX);

      return {
        startX,
        startY,
        stepX,
        stepY,
        width: passWidth,
        height: passSize(height, startY, stepY),
        rowBytes: Math.ceil((passWidth * bitsPerPixel) / 8),
      };
    })
    .filter((pass) => pass.width > 0 && pass.height > 0);
};

const inflateRows = (idatChunks, expectedLength) => {
  if (expectedLength > MAX_PNG_DECODED_BYTES) {
    throw new Error(`PNG decoded data exceeds ${MAX_PNG_DECODED_BYTES} byte validation limit`);
  }

  const compressed = Buffer.concat(idatChunks);

  const { buffer: inflated, engine } = inflateSync(compressed, {
    info: true,
    maxOutputLength: expectedLength + 1,
  });

  if (engine.bytesWritten !== compressed.length) {
    throw new Error("PNG IDAT contains trailing compressed input");
  }

  if (inflated.length !== expectedLength) {
    throw new Error("PNG IDAT data length does not match image rows");
  }

  return inflated;
};

export const inflatePng = (header, idatChunks) => {
  const bitsPerPixel = pngChannels(header.colorType) * header.bitDepth;
  const filterStride = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const passes = imagePasses(header, bitsPerPixel);

  const expectedLength = passes.reduce(
    (total, { height, rowBytes }) => total + height * (rowBytes + 1),
    0,
  );

  return { passes, filterStride, inflated: inflateRows(idatChunks, expectedLength) };
};
