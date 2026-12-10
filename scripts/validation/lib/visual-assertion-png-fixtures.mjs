import { pngFixtureHeader } from "./png-fixture-header.mjs";
import { ADAM7_PASSES } from "../../../skills/engineering-workflows/drawio-diagrams/scripts/lib/png-layout.mjs";
import { crc32, deflateSync } from "node:zlib";

const signature = Buffer.from("89504e470d0a1a0a", "hex");

export const pngChunk = (type, data) => {
  const header = Buffer.alloc(8);
  const checksum = Buffer.alloc(4);

  header.writeUInt32BE(data.length, 0);
  header.write(type, 4, "ascii");
  checksum.writeUInt32BE(crc32(data, crc32(header.subarray(4))), 0);

  return Buffer.concat([header, data, checksum]);
};

const imageHeader = (width, height, colorType, interlaced = false) =>
  pngChunk("IHDR", pngFixtureHeader(width, height, colorType, interlaced));

const encodePng = (header, rows, { extraChunks = [], zlibSuffix = Buffer.alloc(0) } = {}) => {
  const compressed = deflateSync(Buffer.concat(rows));

  return Buffer.concat([
    signature,
    header,
    ...extraChunks,
    pngChunk("IDAT", Buffer.concat([compressed, zlibSuffix])),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
};

const colorRows = ({ width, height, channels, pass, pixelAt }) => {
  const [startX, startY, stepX, stepY] = pass;
  const passWidth = Math.ceil((width - startX) / stepX);
  const rows = [];

  if (passWidth <= 0) {
    return rows;
  }

  for (let y = startY; y < height; y += stepY) {
    const row = Buffer.alloc(1 + passWidth * channels);
    let offset = 1;

    for (let x = startX; x < width; x += stepX) {
      Buffer.from(pixelAt(x, y)).copy(row, offset, 0, channels);
      offset += channels;
    }

    rows.push(row);
  }

  return rows;
};

export const makeRgbaPng = (
  width,
  height,
  pixelAt,
  { interlaced = false, zlibSuffix = Buffer.alloc(0) } = {},
) => {
  const passes = interlaced ? ADAM7_PASSES : [[0, 0, 1, 1]];
  const rows = passes.flatMap((pass) => colorRows({ width, height, channels: 4, pass, pixelAt }));

  return encodePng(imageHeader(width, height, 6, interlaced), rows, { zlibSuffix });
};

export const makeRgbPng = (width, height, pixelAt) => {
  const rows = colorRows({ width, height, channels: 3, pass: [0, 0, 1, 1], pixelAt });

  return encodePng(imageHeader(width, height, 2), rows);
};

export const makeIndexedPng = (width, height, { palette, transparency }, indexAt) => {
  const rows = colorRows({
    width,
    height,
    channels: 1,
    pass: [0, 0, 1, 1],
    pixelAt: (x, y) => [indexAt(x, y)],
  });

  return encodePng(imageHeader(width, height, 3), rows, {
    extraChunks: [
      pngChunk("PLTE", Buffer.from(palette)),
      pngChunk("tRNS", Buffer.from(transparency)),
    ],
  });
};
