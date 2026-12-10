import { createHash } from "node:crypto";

import { canonicalPngPixel } from "./visual-png-color.mjs";
import { reconstructPngRow } from "./visual-png-filter.mjs";
import { inflatePng } from "./visual-png-inflate.mjs";

const recordPixel = (state, pixel, offset) => {
  const [red, green, blue, alpha] = pixel;
  const key = ((red * 256 + green) * 256 + blue) * 256 + alpha;

  state.canonicalPixels.set(pixel, offset);
  state.visitedPixelCount += 1;

  if (state.distinctPixels.size < 2) {
    state.distinctPixels.add(key);
  }

  if (alpha === 0) {
    state.transparentPixelCount += 1;

    return;
  }

  state.visiblePixelCount += 1;

  if (state.visibleDistinctPixels.size < 2) {
    state.visibleDistinctPixels.add(key);
  }
};

const recordRow = (state, row, pass, y) => {
  const { header, transparency } = state;
  const canvasY = pass.startY + y * pass.stepY;

  for (let x = 0; x < pass.width; x += 1) {
    const pixel = canonicalPngPixel(row, x, header, transparency);
    const canvasX = pass.startX + x * pass.stepX;
    recordPixel(state, pixel, (canvasY * header.width + canvasX) * 4);
  }
};

const decodePass = (state, pass, inflated, stride) => {
  const { rowBytes } = pass;
  let previous = Buffer.alloc(rowBytes);

  for (let y = 0; y < pass.height; y += 1) {
    const start = state.offset;
    const end = start + rowBytes + 1;
    const encoded = inflated.subarray(start + 1, end);
    const row = reconstructPngRow(inflated[start], encoded, previous, stride);

    recordRow(state, row, pass, y);
    state.offset = end;
    previous = row;
  }
};

const summarizePixels = (state) => {
  const { width, height } = state.header;
  const { distinctPixels, visibleDistinctPixels, visiblePixelCount, transparentPixelCount } = state;
  const { canonicalPixels } = state;

  const nonblank =
    transparentPixelCount > 0 ? visiblePixelCount > 0 : visibleDistinctPixels.size > 1;

  const pixelDigest = createHash("sha256")
    .update(`${width}\0${height}\0rgba8\0`, "utf-8")
    .update(canonicalPixels)
    .digest("hex");

  return {
    distinctPixels: distinctPixels.size,
    visibleDistinctPixels: visibleDistinctPixels.size,
    visiblePixelCount,
    transparentPixelCount,
    nonblank,
    pixelDigest,
    canonicalPixels,
  };
};

export const decodePngPixels = ({ header, transparency, idatChunks }) => {
  const { passes, inflated, filterStride } = inflatePng(header, idatChunks);
  const pixelCount = header.width * header.height;

  const state = {
    header,
    transparency,
    offset: 0,
    visitedPixelCount: 0,
    transparentPixelCount: 0,
    visiblePixelCount: 0,
    visibleDistinctPixels: new Set(),
    distinctPixels: new Set(),
    canonicalPixels: Buffer.alloc(pixelCount * 4),
  };

  for (const pass of passes) {
    decodePass(state, pass, inflated, filterStride);
  }

  if (state.offset !== inflated.length || state.visitedPixelCount !== pixelCount) {
    throw new Error("PNG decoded passes do not cover the complete canvas");
  }

  return summarizePixels(state);
};
