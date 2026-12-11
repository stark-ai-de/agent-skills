import zlib from "node:zlib";

export const pngChunk = function pngChunk(type, data = Buffer.alloc(0)) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([typeBuffer, data])));

  return Buffer.concat([length, typeBuffer, data, crc]);
};

export const pngIhdr = function pngIhdr(width, height, { bitDepth = 8, colorType = 6 } = {}) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = bitDepth;
  data[9] = colorType;

  return pngChunk("IHDR", data);
};

export const scanline = function scanline(width, red, green, blue) {
  const bytes = [0];

  for (let pixel = 0; pixel < width; pixel += 1) {
    bytes.push(red, green, blue, 255);
  }

  return zlib.deflateSync(Buffer.from(bytes));
};

export const insertPngChunkBeforeIend = function insertPngChunkBeforeIend(png, type, data) {
  return Buffer.concat([png.subarray(0, -12), pngChunk(type, data), png.subarray(-12)]);
};
