import { PNG_CHANNELS } from "../../../skills/engineering-workflows/drawio-diagrams/scripts/lib/png-layout.mjs";

export const pngChannels = (colorType) => {
  const channels = PNG_CHANNELS.get(colorType);

  if (channels === undefined) {
    throw new Error(`unsupported PNG color type ${colorType}`);
  }

  return channels;
};

const sampleFromRow = (row, sampleIndex, bitDepth) => {
  if (bitDepth === 16) {
    return row.readUInt16BE(sampleIndex * 2);
  }

  if (bitDepth === 8) {
    return row[sampleIndex];
  }

  const bitOffset = sampleIndex * bitDepth;
  const byte = row[Math.floor(bitOffset / 8)];
  const shift = 8 - bitDepth - (bitOffset % 8);

  return Math.floor(byte / 2 ** shift) % 2 ** bitDepth;
};

const canonicalChannel = (value, bitDepth) => {
  if (bitDepth === 8) {
    return value;
  }

  return Math.round((value * 255) / (2 ** bitDepth - 1));
};

const grayscale = ([value], bitDepth, { grayscaleValue }) => {
  const channel = canonicalChannel(value, bitDepth);

  return [channel, channel, channel, grayscaleValue === value ? 0 : 255];
};

const truecolor = (samples, bitDepth, { rgbValues }) => {
  const alpha = rgbValues?.every((value, index) => value === samples[index]) ? 0 : 255;

  return [...samples.map((sample) => canonicalChannel(sample, bitDepth)), alpha];
};

const indexed = ([index], _bitDepth, { paletteColors, palette }) => {
  const color = paletteColors?.subarray(index * 3, index * 3 + 3);

  if (!color || color.length !== 3) {
    throw new Error(`indexed PNG uses missing palette entry ${index}`);
  }

  return [...color, palette?.[index] ?? 255];
};

const grayscaleAlpha = ([value, alpha], bitDepth) => {
  const channel = canonicalChannel(value, bitDepth);

  return [channel, channel, channel, canonicalChannel(alpha, bitDepth)];
};

const pixelByColor = new Map([
  [0, grayscale],
  [2, truecolor],
  [3, indexed],
  [4, grayscaleAlpha],
  [6, (samples, bitDepth) => samples.map((sample) => canonicalChannel(sample, bitDepth))],
]);

export const canonicalPngPixel = (row, x, header, transparency) => {
  const { bitDepth, colorType } = header;
  const channels = pngChannels(colorType);

  const samples = Array.from({ length: channels }, (_, channel) =>
    sampleFromRow(row, x * channels + channel, bitDepth),
  );

  const pixel = pixelByColor.get(colorType)(samples, bitDepth, transparency);

  return pixel[3] === 0 ? [0, 0, 0, 0] : pixel;
};
