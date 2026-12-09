export const embeddedSvgPayload = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>',
).toString("base64");

export const invalidEmbeddedFixtures = [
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

export const resourceFixtures = [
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
