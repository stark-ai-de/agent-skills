import { PNG_BIT_DEPTHS } from "../../../skills/engineering-workflows/drawio-diagrams/scripts/lib/shared/png-format.mjs";

export const MAX_PNG_DIMENSION = 32_768;

const MAX_PNG_PIXELS = 16_000_000;

const validateDimensions = ({ width, height }) => {
  if (!width || !height) {
    throw new Error("PNG dimensions must be positive");
  }

  if (width > MAX_PNG_DIMENSION || height > MAX_PNG_DIMENSION) {
    throw new Error(`PNG dimension exceeds ${MAX_PNG_DIMENSION} pixel validation limit`);
  }

  if (width * height > MAX_PNG_PIXELS) {
    throw new Error(`PNG exceeds ${MAX_PNG_PIXELS} pixel validation limit`);
  }
};

export const parsePngHeader = (data) => {
  if (data.length !== 13) {
    throw new Error("invalid PNG IHDR length");
  }

  const width = data.readUInt32BE(0);
  const height = data.readUInt32BE(4);
  const [bitDepth, colorType, compressionMethod, filterMethod, interlaceMethod] = data.subarray(8);
  const header = { width, height, bitDepth, colorType, interlaceMethod };

  validateDimensions(header);

  if (!PNG_BIT_DEPTHS.get(colorType)?.has(bitDepth)) {
    throw new Error(`invalid PNG bit depth ${bitDepth} for color type ${colorType}`);
  }

  if (compressionMethod !== 0 || filterMethod !== 0) {
    throw new Error("unsupported PNG compression or filter method");
  }

  if (![0, 1].includes(interlaceMethod)) {
    throw new Error("invalid PNG interlace method");
  }

  return header;
};
