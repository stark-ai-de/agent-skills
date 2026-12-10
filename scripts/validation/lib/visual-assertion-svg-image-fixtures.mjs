import {
  embeddedSvgPayload,
  invalidEmbeddedFixtures,
  resourceFixtures,
} from "./visual-assertion-svg-resource-fixtures.mjs";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { makeRgbaPng, pngChunk } from "./visual-assertion-png-fixtures.mjs";

const nestedEmbeddedSvgSource = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image width="24" height="24" href="data:image/svg+xml;base64,${embeddedSvgPayload}"/><path d="M0 0h24v24H0z"/></svg>`;

const nestedEmbeddedSvgPayload = Buffer.from(nestedEmbeddedSvgSource).toString("base64");

const nestedUnsafeObjectPayload = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><object data="data:image/svg+xml;base64,${embeddedSvgPayload}"/><path d="M0 0h24v24H0z"/></svg>`,
).toString("base64");

const nestedUnsafeSrcsetPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image srcset="https://cdn.example/nested.svg"/><path d="M0 0h24v24H0z"/></svg>',
).toString("base64");

const nestedUnsafeImageSetPayload = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path style='background-image:image-set("https://cdn.example/nested.png" 1x)' d="M0 0h24v24H0z"/></svg>`,
).toString("base64");

const referencedSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><path id="mark" d="M0 0h24v24H0z"/></defs><use href="#mark"/></svg>',
).toString("base64");

const compactArcSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M19.503 0H4.496A4.496 4.496 0 000 4.496v15.007A4.496 4.496 0 004.496 24h15.007A4.496 4.496 0 0024 19.503V4.496A4.496 4.496 0 0019.503 0z"/></svg>',
).toString("base64");

const strokedOpenSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" d="M1 1L20 20"/></svg>',
).toString("base64");

const zeroLengthRoundSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" d="M12 12L12 12"/></svg>',
).toString("base64");

const zeroLengthSquareSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" stroke-width="4" stroke-linecap="square" d="M12 12L12 12"/></svg>',
).toString("base64");

const strokedCollinearSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon fill="none" stroke="#000" points="1,1 12,12 20,20"/></svg>',
).toString("base64");

const strokedCollinearPolylineSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline fill="none" stroke="#000" points="1,1 12,12 20,20"/></svg>',
).toString("base64");

const filledNonCollinearSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline points="1,1 20,1 12,20"/></svg>',
).toString("base64");

const resolvedResourceSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="paint"><stop offset="0"/></linearGradient><path id="mark" d="M0 0h24v24H0z"/></defs><image href="#mark" width="24" height="24"/><path fill="url(#paint)" d="M0 0h24v24H0z"/></svg>',
).toString("base64");

const malformedPngFixtures = () => {
  const shortPngHeader = Buffer.alloc(13);
  shortPngHeader.writeUInt32BE(1, 0);
  shortPngHeader.writeUInt32BE(1, 4);
  shortPngHeader[8] = 8;
  shortPngHeader[9] = 6;

  const shortScanlinePng = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    pngChunk("IHDR", shortPngHeader),
    pngChunk("IDAT", zlib.deflateSync(Buffer.from([0]))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");

  const oversizedDecodedHeader = Buffer.from(shortPngHeader);
  oversizedDecodedHeader.writeUInt32BE(32_768, 0);
  oversizedDecodedHeader.writeUInt32BE(32_768, 4);

  const oversizedDecodedPng = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    pngChunk("IHDR", oversizedDecodedHeader),
    pngChunk("IDAT", zlib.deflateSync(Buffer.from([0]))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");

  return [
    [
      "invalid-png-fallback.svg",
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><image href="data:image/png;base64,${shortScanlinePng}"/></svg>`,
    ],
    [
      "oversized-png-fallback.svg",
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><image href="data:image/png;base64,${oversizedDecodedPng}"/></svg>`,
    ],
  ];
};

const plainFixtures = [
  ["valid.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>Client</text></svg>'],
];

const themeFixtures = [
  ["fixed-light.svg", "light"],
  ["fixed-dark.svg", "dark"],
  ["adaptive.svg", "light dark"],
  ["unsupported-theme.svg", "light dark sepia"],
].map(([name, colorScheme]) => [
  name,
  `<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: ${colorScheme};"><rect width="24" height="24"/></svg>`,
]);

const canvasFixtures = [
  [
    "quoted-theme-lookalike.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" style="content: ';color-scheme: light;';"><rect width="24" height="24"/></svg>`,
  ],
  [
    "matching-canvas.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="1.2px" height="2.1px"><rect width="2" height="3"/></svg>',
  ],
  ["matching-canvas.png", makeRgbaPng(2, 3, () => [20, 80, 220, 255])],
  ["mismatched-canvas.png", makeRgbaPng(3, 3, () => [20, 80, 220, 255])],
];

const embeddedPngPayload = makeRgbaPng(1, 1, () => [20, 80, 220, 255]).toString("base64");

const primaryImages = [
  [
    "embedded-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><text>Logo</text></svg>`,
  ],
  [
    "nested-embedded-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,${nestedEmbeddedSvgPayload}"/></svg>`,
  ],
  [
    "nested-unsafe-object.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,${nestedUnsafeObjectPayload}"/></svg>`,
  ],
  [
    "nested-unsafe-srcset.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,${nestedUnsafeSrcsetPayload}"/></svg>`,
  ],
  [
    "nested-unsafe-image-set.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,${nestedUnsafeImageSetPayload}"/></svg>`,
  ],
  [
    "embedded-image-with-png-fallback.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><image href="data:image/png;base64,${embeddedPngPayload}"/><a href="https://www.drawio.com/doc/faq/svg-export-text-problems"><text>Logo</text></a></svg>`,
  ],
  [
    "embedded-use-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${referencedSvgPayload}"/></svg>`,
  ],
  [
    "embedded-compact-arc-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${compactArcSvgPayload}"/></svg>`,
  ],
  [
    "embedded-stroked-open-path-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${strokedOpenSvgPayload}"/></svg>`,
  ],
];

const verifiedEmbeddedFixtures = [
  ["embedded-zero-length-round-image.svg", zeroLengthRoundSvgPayload],
  ["embedded-zero-length-square-image.svg", zeroLengthSquareSvgPayload],
  ["embedded-stroked-collinear-image.svg", strokedCollinearSvgPayload],
  ["embedded-stroked-collinear-polyline-image.svg", strokedCollinearPolylineSvgPayload],
  ["embedded-filled-non-collinear-image.svg", filledNonCollinearSvgPayload],
  ["embedded-resolved-local-resources-image.svg", resolvedResourceSvgPayload],
].map(([name, payload]) => [
  name,
  `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${payload}"/></svg>`,
]);

const malformedFixtures = [
  [
    "remote-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://cdn.example/logo.svg"/></svg>',
  ],
  [
    "mixed-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><image href="https://cdn.example/logo.svg"/></svg>`,
  ],
  [
    "foreign-namespace-image.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:e="urn:not-svg"><e:image href="data:image/svg+xml,${embeddedSvgPayload}"/></svg>`,
  ],
  [
    "empty-embedded-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,"/></svg>',
  ],
  [
    "invalid-embedded-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,not-an-svg"/></svg>',
  ],
  [
    "malformed-percent-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><image width="24" height="24" href="data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2024%2024%22%3E%GG%3Cpath%20d%3D%22M0%200h24v24H0z%22%2F%3E%3C%2Fsvg%3E"/></svg>',
  ],
];

const emptyBoundedSvg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>',
).toString("base64");

export const writeSvgImageFixtures = (root) => {
  for (const [file, contents] of [
    ...plainFixtures,
    ...themeFixtures,
    ...canvasFixtures,
    ...primaryImages,
    ...verifiedEmbeddedFixtures,
    ...malformedPngFixtures(),
    ...malformedFixtures,
    [
      "empty-bounded-image.svg",
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${emptyBoundedSvg}"/></svg>`,
    ],
    ...invalidEmbeddedFixtures,
    ...resourceFixtures,
  ]) {
    fs.writeFileSync(path.join(root, file), contents);
  }

  return { embeddedSvgPayload, nestedEmbeddedSvgSource, nestedUnsafeObjectPayload };
};
