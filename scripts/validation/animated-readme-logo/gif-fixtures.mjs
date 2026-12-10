const gifFrame = function gifFrame(width, height, delayCentiseconds) {
  const descriptor = Buffer.alloc(10);
  descriptor[0] = 0x2c;
  descriptor.writeUInt16LE(width, 5);
  descriptor.writeUInt16LE(height, 7);
  const graphicControl = Buffer.from([0x21, 0xf9, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00]);
  graphicControl.writeUInt16LE(delayCentiseconds, 4);

  return Buffer.concat([graphicControl, descriptor, Buffer.from([0x02, 0x02, 0x44, 0x0a, 0x00])]);
};

export const makeGif = function makeGif({
  animated,
  width = 2,
  height = 1,
  delayCentiseconds = 1,
  frameDelaysCentiseconds,
}) {
  const header = Buffer.alloc(13);
  header.write("GIF89a", 0, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0x80;
  const globalColorTable = Buffer.from([0, 0, 0, 255, 255, 255]);

  const loop = Buffer.from([
    0x21,
    0xff,
    0x0b,
    ...Buffer.from("NETSCAPE2.0", "ascii"),
    0x03,
    0x01,
    0x00,
    0x00,
    0x00,
  ]);

  const delays =
    frameDelaysCentiseconds ?? Array.from({ length: animated ? 2 : 1 }, () => delayCentiseconds);

  return Buffer.concat([
    header,
    globalColorTable,
    ...(animated ? [loop] : []),
    ...delays.map((delay) => gifFrame(width, height, delay)),
    Buffer.from([0x3b]),
  ]);
};
