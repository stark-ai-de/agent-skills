import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { makeRgbaPng, pngChunk } from "./visual-assertion-png-fixtures.mjs";

const embeddedSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>',
).toString("base64");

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

const invalidEmbeddedFixtures = [
  [
    "empty-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path/></svg>',
  ],
  [
    "zero-sized-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="0" height="24"/></svg>',
  ],
  [
    "empty-text-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text>   </text></svg>',
  ],
  [
    "malformed-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="garbage"/></svg>',
  ],
  [
    "incomplete-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0 L"/></svg>',
  ],
  [
    "zero-length-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0L0 0"/></svg>',
  ],
  [
    "open-fill-only-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 1L20 20"/></svg>',
  ],
  [
    "zero-length-butt-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" stroke-width="4" stroke-linecap="butt" d="M12 12L12 12"/></svg>',
  ],
  [
    "collinear-polyline-fill-only-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline points="1,1 12,12 20,20"/></svg>',
  ],
  [
    "collinear-polygon-fill-only-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon points="1,1 12,12 20,20"/></svg>',
  ],
  [
    "missing-local-image-fragment-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="#missing" width="24" height="24"/></svg>',
  ],
  [
    "missing-local-css-fragment-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="url(#missing)" d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "embedded-xml-stylesheet-image.svg",
    '<?xml-stylesheet href="https://cdn.example/icon.css"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "embedded-xml-base-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://cdn.example/" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "embedded-animation-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path id="mark" d="M0 0h24v24H0z"><animate attributeName="opacity" values="1;0;1" dur="1s"/></path></svg>',
  ],
  [
    "transparent-current-color-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="transparent"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "stylesheet-hidden-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><style>.mark{display:none}</style><path class="mark" d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "rgb-alpha-zero-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="rgb(0 0 0 / 0)" d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "inherited-transparent-current-color-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g color="transparent"><path fill="currentColor" d="M0 0h24v24H0z"/></g></svg>',
  ],
  [
    "nonfinite-path-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" d="M0 0L1e999 20"/></svg>',
  ],
  [
    "nonfinite-polyline-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline fill="none" stroke="#000" points="0,0 1e999,20"/></svg>',
  ],
  [
    "nonfinite-polygon-image.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon fill="none" stroke="#000" points="0,0 20,0 1e999,20"/></svg>',
  ],
].map(([name, embedded]) => [
  name,
  `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${Buffer.from(embedded).toString("base64")}"/></svg>`,
]);

const externalResourceFixtures = [
  [
    "external-linear-gradient.svg",
    '<linearGradient href="https://cdn.example/paint.svg#gradient"/>',
  ],
  [
    "external-radial-gradient.svg",
    '<radialGradient href="https://cdn.example/paint.svg#gradient"/>',
  ],
  ["external-pattern.svg", '<pattern href="https://cdn.example/paint.svg#pattern"/>'],
  ["external-filter.svg", '<filter href="https://cdn.example/effects.svg#shadow"/>'],
  ["external-mpath.svg", '<mpath href="https://cdn.example/motion.svg#path"/>'],
  [
    "external-animate.svg",
    '<animate href="https://cdn.example/mark.svg#icon" attributeName="opacity"/>',
  ],
].map(([name, resource]) => [
  name,
  `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/>${resource}</svg>`,
]);

const resourceFixtures = [
  [
    "foreign-object-remote.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><img src="https://cdn.example/logo.svg"/></div></foreignObject></svg>`,
  ],
  [
    "css-remote.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><style>.logo{background:url(https://cdn.example/logo.svg)}</style></svg>`,
  ],
  [
    "external-use.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><use href="https://cdn.example/symbols.svg#logo"/></svg>`,
  ],
  ...externalResourceFixtures,
  [
    "local-resource-hrefs.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="mark" d="M0 0h24v24H0z"/><linearGradient id="paint"/><linearGradient href="#paint"/><pattern id="pattern"/><pattern href="#pattern"/><filter id="shadow"/><filter href="#shadow"/></defs><image href="data:image/svg+xml,${embeddedSvgPayload}"/><use href="#mark"/><mpath href="#mark"/></svg>`,
  ],
  [
    "missing-local-image-fragment.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><image href="#missing" width="24" height="24"/></svg>`,
  ],
  [
    "missing-local-css-fragment.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><path fill="url(#missing)" d="M0 0h24v24H0z"/></svg>`,
  ],
  [
    "resolved-local-resources.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="paint"><stop offset="0"/></linearGradient><image id="logo" href="data:image/svg+xml,${embeddedSvgPayload}"/></defs><image href="#logo" width="24" height="24"/><path fill="url(#paint)" d="M0 0h24v24H0z"/></svg>`,
  ],
  [
    "smil-set-mutation.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image id="logo" href="data:image/svg+xml,${embeddedSvgPayload}"/><set href="#logo" attributeName="href" to="https://cdn.example/icon.svg"/></svg>`,
  ],
  [
    "smil-animate-values-mutation.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image id="logo" href="data:image/svg+xml,${embeddedSvgPayload}"/><animate href="#logo" attributeName="href" values="data:image/svg+xml,${embeddedSvgPayload};https://cdn.example/icon.svg"/></svg>`,
  ],
  [
    "srcset-remote.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><img src="data:image/svg+xml,${embeddedSvgPayload}" srcset="https://cdn.example/logo.svg 2x"/></div></foreignObject></svg>`,
  ],
  [
    "remote-text-path.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><text><textPath href="https://cdn.example/path.svg#text">Logo</textPath></text></svg>`,
  ],
  [
    "remote-iframe.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://cdn.example/embed"/></foreignObject></svg>`,
  ],
  [
    "javascript-link.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><a href="javascript:alert(1)"><text>Logo</text></a></svg>`,
  ],
  [
    "inline-script.svg",
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/><script>alert(1)</script></svg>`,
  ],
  [
    "xml-stylesheet.svg",
    `<?xml-stylesheet href="https://cdn.example/icon.css"?><svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,${embeddedSvgPayload}"/></svg>`,
  ],
  [
    "xml-base.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://cdn.example/"><image href="data:image/svg+xml,${embeddedSvgPayload}"/></svg>`,
  ],
];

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
