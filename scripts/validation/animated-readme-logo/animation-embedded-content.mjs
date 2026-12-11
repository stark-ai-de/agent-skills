import { insertPngChunkBeforeIend } from "./png-fixtures.mjs";
import { appendWebpChunk } from "./webp-fixtures.mjs";

const checkGifExtensionsAndPngMetadata = ({ expectRun, fixture, animatedCli, formats }) => {
  const animatedGif = formats.find((entry) => entry.name === "gif").animated;

  const gifComment = fixture(
    "metadata-comment.gif",
    Buffer.concat([
      animatedGif.subarray(0, -1),
      Buffer.from([0x21, 0xfe, 0x01, 0x78, 0x00]),
      animatedGif.subarray(-1),
    ]),
  );

  expectRun(
    "GIF comment metadata rejection",
    process.execPath,
    [animatedCli, gifComment],
    [1, /\[HIDDEN_METADATA\]/u],
  );

  const gifApplication = fixture(
    "metadata-application.gif",
    Buffer.concat([
      animatedGif.subarray(0, -1),
      Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from("XMP DataXMP", "ascii")]),
      Buffer.from([0x01, 0x78, 0x00]),
      animatedGif.subarray(-1),
    ]),
  );

  expectRun(
    "GIF application metadata rejection",
    process.execPath,
    [animatedCli, gifApplication],
    [1, /\[HIDDEN_METADATA\]/u],
  );

  const animatedPng = formats.find((entry) => entry.name === "apng").animated;

  return { animatedPng };
};

const checkAncillaryPngAndWebpMetadata = ({
  expectRun,
  fixture,
  animatedCli,
  formats,
  animatedPng,
}) => {
  for (const [name, type] of [
    ["text", "tEXt"],
    ["exif", "eXIf"],
    ["icc", "iCCP"],
  ]) {
    const metadataPng = fixture(
      `metadata-${name}.apng`,
      insertPngChunkBeforeIend(animatedPng, type, Buffer.from("neutral-marker")),
    );

    expectRun(
      `PNG ${type} metadata rejection`,
      process.execPath,
      [animatedCli, metadataPng],
      [1, /\[HIDDEN_METADATA\]/u],
    );
  }

  const unknownAncillaryPng = fixture(
    "unknown-ancillary.apng",
    insertPngChunkBeforeIend(animatedPng, "vpAg", Buffer.from([0])),
  );

  expectRun(
    "PNG unknown ancillary rejection",
    process.execPath,
    [animatedCli, unknownAncillaryPng],
    [1, /\[UNSUPPORTED_ANCILLARY_CHUNK\]/u],
  );

  const animatedWebp = formats.find((entry) => entry.name === "webp").animated;

  return { animatedWebp };
};

const checkWebpMetadataFlag = ({ expectRun, fixture, animatedCli, animatedWebp }) => {
  for (const type of ["EXIF", "XMP ", "ICCP"]) {
    const metadataWebp = fixture(
      `metadata-${type.trim().toLowerCase()}.webp`,
      appendWebpChunk(animatedWebp, type, Buffer.from("neutral-marker")),
    );

    expectRun(
      `WebP ${type.trim()} metadata rejection`,
      process.execPath,
      [animatedCli, metadataWebp],
      [1, /\[HIDDEN_METADATA\]/u],
    );
  }

  const metadataFlagWebpBytes = Buffer.from(animatedWebp);
  metadataFlagWebpBytes[20] += 0x08;
  const metadataFlagWebp = fixture("metadata-flag.webp", metadataFlagWebpBytes);
  expectRun(
    "WebP metadata flag rejection",
    process.execPath,
    [animatedCli, metadataFlagWebp],
    [1, /\[HIDDEN_METADATA\]/u],
  );
};

export const checkEmbeddedContent = (context) => {
  Object.assign(context, checkGifExtensionsAndPngMetadata(context));
  Object.assign(context, checkAncillaryPngAndWebpMetadata(context));
  checkWebpMetadataFlag(context);
};
