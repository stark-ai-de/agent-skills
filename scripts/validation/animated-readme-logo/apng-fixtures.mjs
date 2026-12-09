import { pngChunk, pngIhdr, scanline } from "./png-fixtures.mjs";

export const apngFrameControl = function apngFrameControl(sequence, width, height) {
  const data = Buffer.alloc(26);
  data.writeUInt32BE(sequence, 0);
  data.writeUInt32BE(width, 4);
  data.writeUInt32BE(height, 8);
  data.writeUInt16BE(1, 20);
  data.writeUInt16BE(10, 22);

  return pngChunk("fcTL", data);
};

export const makePng = function makePng({ animated, width = 2, height = 1 }) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const firstImage = scanline(width, 220, 30, 50);

  if (!animated) {
    return Buffer.concat([
      signature,
      pngIhdr(width, height),
      pngChunk("IDAT", firstImage),
      pngChunk("IEND"),
    ]);
  }

  const animationControl = Buffer.alloc(8);
  animationControl.writeUInt32BE(2, 0);
  animationControl.writeUInt32BE(0, 4);
  const secondData = scanline(width, 20, 80, 220);
  const frameData = Buffer.alloc(4 + secondData.length);
  frameData.writeUInt32BE(2, 0);
  secondData.copy(frameData, 4);

  return Buffer.concat([
    signature,
    pngIhdr(width, height),
    pngChunk("acTL", animationControl),
    apngFrameControl(0, width, height),
    pngChunk("IDAT", firstImage),
    apngFrameControl(1, width, height),
    pngChunk("fdAT", frameData),
    pngChunk("IEND"),
  ]);
};

export const frameData = (sequence, compressed) => {
  const data = Buffer.alloc(4 + compressed.length);
  data.writeUInt32BE(sequence, 0);
  compressed.copy(data, 4);

  return pngChunk("fdAT", data);
};
