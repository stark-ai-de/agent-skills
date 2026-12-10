const validatePaletteOrder = ({ header, seenPlte, seenTrns, idatChunks }) => {
  const { colorType } = header;

  if (seenPlte || seenTrns || idatChunks.length > 0) {
    throw new Error("invalid PNG PLTE chunk order");
  }

  if (colorType === 0 || colorType === 4) {
    throw new Error(`PNG color type ${colorType} must not contain PLTE`);
  }
};

export const parsePngPalette = (state, data) => {
  validatePaletteOrder(state);

  const { colorType, bitDepth } = state.header;

  if (data.length === 0 || data.length % 3 !== 0 || data.length > 768) {
    throw new Error("invalid PNG PLTE length");
  }

  if (colorType === 3 && data.length / 3 > 2 ** bitDepth) {
    throw new Error("PNG PLTE has more entries than indexed bit depth allows");
  }

  state.transparency.paletteColors = Buffer.from(data);
};

const parseGrayscaleKey = (data) => {
  if (data.length !== 2) {
    throw new Error("invalid PNG tRNS length for grayscale image");
  }

  return data.readUInt16BE(0);
};

const parseRgbKey = (data) => {
  if (data.length !== 6) {
    throw new Error("invalid PNG tRNS length for truecolor image");
  }

  return [data.readUInt16BE(0), data.readUInt16BE(2), data.readUInt16BE(4)];
};

const parseIndexedAlpha = (data, paletteColors) => {
  if (data.length === 0 || data.length > paletteColors.length / 3) {
    throw new Error("invalid PNG tRNS length for indexed image");
  }

  return Buffer.from(data);
};

export const parsePngTransparency = (state, data) => {
  const { header, seenPlte, seenTrns, idatChunks, transparency } = state;
  const { colorType } = header;

  if (seenTrns || idatChunks.length > 0) {
    throw new Error("invalid PNG tRNS chunk order");
  }

  if (colorType === 3 && !seenPlte) {
    throw new Error("indexed PNG tRNS must follow PLTE");
  }

  switch (colorType) {
    case 0: {
      transparency.grayscaleValue = parseGrayscaleKey(data);
      break;
    }

    case 2: {
      transparency.rgbValues = parseRgbKey(data);
      break;
    }

    case 3: {
      transparency.palette = parseIndexedAlpha(data, transparency.paletteColors);
      break;
    }

    default: {
      throw new Error(`PNG color type ${colorType} must not contain tRNS`);
    }
  }
};
