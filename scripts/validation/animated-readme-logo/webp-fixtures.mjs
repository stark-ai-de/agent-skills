const uint24Le = function uint24Le(value) {
  const bytes = Buffer.alloc(3);
  bytes.writeUIntLE(value, 0, bytes.length);

  return bytes;
};

const webpChunk = function webpChunk(type, data) {
  const header = Buffer.alloc(8);
  header.write(type, 0, "ascii");
  header.writeUInt32LE(data.length, 4);

  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
};

const vp8l = function vp8l(width, height) {
  const data = Buffer.alloc(6);
  data[0] = 0x2f;
  const dimensionRange = 2 ** 14;
  data.writeUInt32LE(width - 1 + (height - 1) * dimensionRange, 1);

  return data;
};

const anmf = function anmf(width, height, colorByte) {
  const header = Buffer.alloc(16);
  uint24Le(width - 1).copy(header, 6);
  uint24Le(height - 1).copy(header, 9);
  uint24Le(100).copy(header, 12);

  return webpChunk(
    "ANMF",
    Buffer.concat([
      header,
      webpChunk("VP8L", Buffer.concat([vp8l(width, height), Buffer.from([colorByte])])),
    ]),
  );
};

export const makeWebp = function makeWebp({ animated, width = 2, height = 1 }) {
  let chunks;

  if (animated) {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x02;
    uint24Le(width - 1).copy(vp8x, 4);
    uint24Le(height - 1).copy(vp8x, 7);
    const anim = Buffer.alloc(6);
    anim.writeUInt16LE(0, 4);
    chunks = Buffer.concat([
      webpChunk("VP8X", vp8x),
      webpChunk("ANIM", anim),
      anmf(width, height, 0),
      anmf(width, height, 1),
    ]);
  } else {
    chunks = webpChunk("VP8L", Buffer.concat([vp8l(width, height), Buffer.from([0])]));
  }

  const riff = Buffer.alloc(12);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(chunks.length + 4, 4);
  riff.write("WEBP", 8, "ascii");

  return Buffer.concat([riff, chunks]);
};

export const appendWebpChunk = function appendWebpChunk(webp, type, data) {
  const chunks = Buffer.concat([webp.subarray(12), webpChunk(type, data)]);
  const riff = Buffer.from(webp.subarray(0, 12));
  riff.writeUInt32LE(chunks.length + 4, 4);

  return Buffer.concat([riff, chunks]);
};
