import { apngFrameControl, frameData } from "./apng-fixtures.mjs";
import { pngChunk, pngIhdr, scanline } from "./png-fixtures.mjs";

const checkExcludedDefaultFrame = ({ expectRun, fixture, animatedCli }) => {
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const apngControl = Buffer.alloc(8);
  apngControl.writeUInt32BE(2, 0);
  const firstApngData = scanline(2, 220, 30, 50);
  const secondApngData = scanline(2, 20, 80, 220);

  const defaultImageExcluded = fixture(
    "default-image-excluded.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1),
      pngChunk("acTL", apngControl),
      pngChunk("IDAT", firstApngData),
      apngFrameControl(0, 2, 1),
      frameData(1, secondApngData),
      apngFrameControl(2, 2, 1),
      frameData(3, firstApngData),
      pngChunk("IEND"),
    ]),
  );

  expectRun(
    "APNG accepts excluded default image ordering",
    process.execPath,
    [animatedCli, defaultImageExcluded],
    [0, /Frames: 2/u],
  );

  return { pngSignature, apngControl, firstApngData, secondApngData };
};

const checkIncludedDefaultAndEarlyFrameData = ({
  expectRun,
  fixture,
  animatedCli,
  pngSignature,
  apngControl,
  firstApngData,
  secondApngData,
}) => {
  const mismatchedIncludedDefault = fixture(
    "mismatched-included-default.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1),
      pngChunk("acTL", apngControl),
      apngFrameControl(0, 1, 1),
      pngChunk("IDAT", firstApngData),
      apngFrameControl(1, 2, 1),
      frameData(2, secondApngData),
      pngChunk("IEND"),
    ]),
  );

  expectRun(
    "APNG included default frame must match canvas",
    process.execPath,
    [animatedCli, mismatchedIncludedDefault],
    [1, /\[INVALID_FCTL\]/u],
  );

  const fdatBeforeIdat = fixture(
    "fdat-before-idat.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1),
      pngChunk("acTL", apngControl),
      apngFrameControl(0, 2, 1),
      frameData(1, firstApngData),
      apngFrameControl(2, 2, 1),
      frameData(3, secondApngData),
      pngChunk("IDAT", firstApngData),
      pngChunk("IEND"),
    ]),
  );

  return { fdatBeforeIdat };
};

const checkLateImageData = ({
  expectRun,
  fixture,
  animatedCli,
  pngSignature,
  apngControl,
  firstApngData,
  secondApngData,
  fdatBeforeIdat,
}) => {
  expectRun(
    "APNG rejects fdAT before IDAT",
    process.execPath,
    [animatedCli, fdatBeforeIdat],
    [1, /\[INVALID_FDAT\]/u],
  );

  const idatAfterFdat = fixture(
    "idat-after-fdat.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1),
      pngChunk("acTL", apngControl),
      apngFrameControl(0, 2, 1),
      pngChunk("IDAT", firstApngData),
      apngFrameControl(1, 2, 1),
      frameData(2, secondApngData),
      pngChunk("IDAT", firstApngData),
      pngChunk("IEND"),
    ]),
  );

  expectRun(
    "APNG rejects IDAT after fdAT",
    process.execPath,
    [animatedCli, idatAfterFdat],
    [1, /\[PNG_ORDER\]/u],
  );
};

const checkIndexedPaletteOrdering = ({
  expectRun,
  fixture,
  animatedCli,
  pngSignature,
  apngControl,
  firstApngData,
}) => {
  const indexedWithoutPalette = fixture(
    "indexed-without-palette.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1, { bitDepth: 8, colorType: 3 }),
      pngChunk("acTL", apngControl),
      apngFrameControl(0, 2, 1),
      pngChunk("IDAT", firstApngData),
      pngChunk("IEND"),
    ]),
  );

  expectRun(
    "APNG indexed image requires PLTE",
    process.execPath,
    [animatedCli, indexedWithoutPalette],
    [1, /\[MISSING_PLTE\]/u],
  );

  const latePalette = fixture(
    "late-palette.apng",
    Buffer.concat([
      pngSignature,
      pngIhdr(2, 1),
      pngChunk("acTL", apngControl),
      apngFrameControl(0, 2, 1),
      pngChunk("IDAT", firstApngData),
      pngChunk("PLTE", Buffer.from([0, 0, 0])),
      pngChunk("IEND"),
    ]),
  );

  expectRun(
    "APNG rejects PLTE after IDAT",
    process.execPath,
    [animatedCli, latePalette],
    [1, /\[INVALID_PLTE\]/u],
  );
};

export const checkApngFrameOrder = (context) => {
  Object.assign(context, checkExcludedDefaultFrame(context));
  Object.assign(context, checkIncludedDefaultAndEarlyFrameData(context));
  checkLateImageData(context);
  checkIndexedPaletteOrdering(context);
};
