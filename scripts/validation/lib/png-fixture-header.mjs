export const pngFixtureHeader = (width, height, colorType, interlaced = false) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = colorType;
  header[12] = interlaced ? 1 : 0;

  return header;
};
