import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import {
  makeIndexedPng,
  makeRgbPng,
  makeRgbaPng,
  pngChunk,
} from "./visual-assertion-png-fixtures.mjs";
import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";

const white = [255, 255, 255, 255];
const marked = (x, y) => (x === 0 && y === 0 ? [0, 0, 0, 255] : white);
const checkerboard = (x, y) => (x + y) % 2;
const palette = [255, 255, 255, 0, 0, 0];

const writeImages = (root, images) => {
  for (const [file, contents] of images) {
    fs.writeFileSync(path.join(root, file), contents);
  }
};

const writeColorFixtures = (root) => {
  const blank = makeRgbaPng(8, 8, () => white);
  const nonblank = makeRgbaPng(8, 8, marked);

  writeImages(root, [
    ["blank.png", blank],
    ["nonblank.png", nonblank],
    ["transparent-hidden-rgb.png", makeRgbaPng(8, 8, (x, y) => [x * 31, y * 29, x + y, 0])],
    ["transparent-zero-rgb.png", makeRgbaPng(8, 8, () => [0, 0, 0, 0])],
    [
      "transparent-content.png",
      makeRgbaPng(8, 8, (x, y) => (x === 0 && y === 0 ? [0, 0, 0, 255] : [255, 255, 255, 0])),
    ],
    ["interlaced-content.png", makeRgbaPng(8, 8, marked, { interlaced: true })],
    ["all-good.png", nonblank],
    ["all-bad.png", blank],
    ["dimensions-good.png", makeRgbaPng(16, 16, marked)],
    ["dimensions-bad.png", nonblank],
    ["pixels-a.png", nonblank],
    ["pixels-a-copy.png", nonblank],
    ["pixels-a-rgb.png", makeRgbPng(8, 8, (x, y) => marked(x, y).slice(0, 3))],
    ["pixels-b.png", makeRgbaPng(8, 8, (x, y) => (x === 1 && y === 1 ? [255, 0, 0, 255] : white))],
  ]);
};

const writePaletteAndProfileFixtures = (root) => {
  writeImages(root, [
    [
      "indexed-transparent.png",
      makeIndexedPng(8, 8, { palette, transparency: [0, 0] }, checkerboard),
    ],
    [
      "indexed-content.png",
      makeIndexedPng(8, 8, { palette, transparency: [0, 255] }, (x, y) =>
        Number(x === 0 && y === 0),
      ),
    ],
    [
      "indexed-duplicate-color.png",
      makeIndexedPng(
        8,
        8,
        { palette: [255, 255, 255, 255, 255, 255], transparency: [255, 255] },
        checkerboard,
      ),
    ],

    ["profile-base.png", makeRgbaPng(64, 64, () => white)],
    [
      "profile-marker-only.png",
      makeRgbaPng(64, 64, (x, y) => (x === 0 && y === 0 ? [255, 0, 0, 255] : white)),
    ],
    ["profile-substantive.png", makeRgbaPng(64, 64, (_x, y) => (y < 4 ? [255, 0, 0, 255] : white))],
  ]);
};

const writeMalformedFixtures = (root) => {
  const overflowHeader = Buffer.alloc(13);

  overflowHeader.writeUInt32BE(1, 0);
  overflowHeader.writeUInt32BE(1, 4);
  overflowHeader[8] = 8;
  overflowHeader[9] = 6;

  const valid = makeRgbaPng(8, 8, marked);
  const corrupt = Buffer.from(valid);

  corrupt[corrupt.length - 1] = 255 - corrupt.at(-1);
  writeImages(root, [
    ["corrupt-crc.png", corrupt],
    ["missing-iend.png", valid.subarray(0, -12)],
    ["trailing-compressed.png", makeRgbaPng(8, 8, marked, { zlibSuffix: Buffer.from([0]) })],
    [
      "inflate-overflow.png",
      Buffer.concat([
        Buffer.from("89504e470d0a1a0a", "hex"),
        pngChunk("IHDR", overflowHeader),
        pngChunk("IDAT", deflateSync(Buffer.alloc(1024 * 1024))),
        pngChunk("IEND", Buffer.alloc(0)),
      ]),
    ],
  ]);
};

const rejectedNonblank = [
  ["blank.png", "blank solid-color PNG passed png_nonblank"],
  ["transparent-hidden-rgb.png", "fully transparent PNG passed png_nonblank"],
  ["indexed-transparent.png", "fully transparent indexed PNG passed png_nonblank"],
  [
    "indexed-duplicate-color.png",
    "uniform indexed PNG with duplicate palette colors passed png_nonblank",
  ],
  ...["corrupt-crc.png", "missing-iend.png", "trailing-compressed.png", "inflate-overflow.png"].map(
    (file) => [file, `${file} passed png_nonblank`],
  ),
];

const rejectedComparisons = [
  [
    "png_nonblank: all-*.png min_size=1",
    "wildcard png_nonblank passed when only one matched PNG was nonblank",
  ],
  [
    "png_dimensions: dimensions-*.png min_width=12 min_height=12",
    "wildcard png_dimensions passed when only one matched PNG met the dimensions",
  ],
  [
    "png_pixels_differ: profile-base.png profile-marker-only.png min_changed_basis_points=25",
    "marker-only PNG difference passed a 25-basis-point changed-pixel floor",
  ],
  [
    "png_pixels_differ: pixels-a.png pixels-a-copy.png",
    "identical decoded PNG pixels passed png_pixels_differ",
  ],
  [
    "png_pixels_differ: pixels-a.png pixels-a-rgb.png",
    "equivalent RGB and RGBA pixels passed png_pixels_differ",
  ],
  [
    "png_pixels_differ: pixels-a.png interlaced-content.png",
    "equivalent interlaced pixels passed png_pixels_differ",
  ],
  [
    "png_pixels_differ: transparent-hidden-rgb.png transparent-zero-rgb.png",
    "hidden RGB under transparent pixels passed png_pixels_differ",
  ],
  [
    "png_pixels_differ: transparent-content.png indexed-content.png",
    "equivalent indexed and RGBA pixels passed png_pixels_differ",
  ],
];

const checkAssertions = (root, expectFailure) => {
  const artifacts = listArtifacts(root);

  for (const assertion of [
    "artifact_exists: \\*.png",
    "png_pixels_differ: pixels-a.png pixels-b.png",
    "png_pixels_differ: profile-base.png profile-substantive.png min_changed_basis_points=25",
    ...[
      "nonblank.png",
      "transparent-content.png",
      "indexed-content.png",
      "interlaced-content.png",
    ].map((file) => `png_nonblank: ${file} min_size=1`),
  ]) {
    evaluateAssertion(parseAssertion(assertion), artifacts);
  }

  for (const [assertion, message] of rejectedComparisons) {
    expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);
  }

  for (const [file, message] of rejectedNonblank) {
    expectFailure(
      () => evaluateAssertion(parseAssertion(`png_nonblank: ${file} min_size=1`), artifacts),
      message,
    );
  }

  for (const threshold of [
    "min_changed_basis_points=0",
    "min_changed_basis_points=10001",
    "ratio=1",
  ]) {
    expectFailure(
      () =>
        parseAssertion(`png_pixels_differ: profile-base.png profile-substantive.png ${threshold}`),
      "invalid png_pixels_differ threshold was accepted",
    );
  }
};

export const runPngNonblankRegression = (expectFailure) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-png-"));

  try {
    writeColorFixtures(root);
    writePaletteAndProfileFixtures(root);
    writeMalformedFixtures(root);
    checkAssertions(root, expectFailure);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};
