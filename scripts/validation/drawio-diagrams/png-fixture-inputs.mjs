import zlib from "node:zlib";

import { pngChunk } from "../animated-readme-logo/png-fixtures.mjs";

const headerChunk = ({
  width = 1,
  height = 1,
  bitDepth = 8,
  colorType = 6,
  compression = 0,
  filter = 0,
  interlace = 0,
}) => {
  const header = Buffer.alloc(13);

  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = bitDepth;
  header[9] = colorType;
  header[10] = compression;
  header[11] = filter;
  header[12] = interlace;

  return pngChunk("IHDR", header);
};

const idatChunks = ({
  decoded = Buffer.from([0, 0, 0, 0, 255]),
  zlibSuffix = Buffer.alloc(0),
  splitIdatAt = null,
}) => {
  const compressed = Buffer.concat([zlib.deflateSync(decoded), zlibSuffix]);

  const parts =
    splitIdatAt === null
      ? [compressed]
      : [compressed.subarray(0, splitIdatAt), compressed.subarray(splitIdatAt)];

  return parts.map((data) => pngChunk("IDAT", data));
};

export const embeddedPng = (options = {}) => {
  const { extraChunks = [] } = options;

  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    headerChunk(options),
    ...extraChunks.map(([type, data]) => pngChunk(type, data)),
    ...idatChunks(options),
    pngChunk("IEND"),
  ]);
};
