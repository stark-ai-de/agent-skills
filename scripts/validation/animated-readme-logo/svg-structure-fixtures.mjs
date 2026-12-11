export const svgStructureAndGeometryCases = [
  [
    "malformed.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path></svg>`,
    /malformed-xml/u,
  ],
  [
    "doctype.svg",
    `<!DOCTYPE svg [<!ENTITY bad "x">]><svg width="10" height="10" viewBox="0 0 10 10"/>`,
    /doctype-forbidden/u,
  ],
  [
    "script.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><script>alert(1)</script></svg>`,
    /active-content/u,
  ],
  [
    "xml-comment.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><!-- hidden authoring note --><path d="M1 1h8v8H1z"/></svg>`,
    /xml-comment-forbidden/u,
  ],
  [
    "metadata.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><metadata>hidden authoring marker</metadata><path d="M1 1h8v8H1z"/></svg>`,
    /hidden-metadata/u,
  ],
  [
    "custom-private-element.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><private-data>hidden authoring marker</private-data><path d="M1 1h8v8H1z"/></svg>`,
    /unsupported-svg-element/u,
  ],
  [
    "custom-private-attribute.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path data-private-note="hidden authoring marker" d="M1 1h8v8H1z"/></svg>`,
    /unsupported-svg-attribute/u,
  ],
  [
    "foreign.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><foreignObject/></svg>`,
    /active-content/u,
  ],
  [
    "event.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10" onload="x"><circle r="1"/></svg>`,
    /event-handler/u,
  ],
  [
    "external.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><use href="https://example.com/a.svg#x"/></svg>`,
    /external-reference/u,
  ],
  [
    "foreign-root.svg",
    `<x:svg xmlns:x="urn:not-svg" width="10" height="10" viewBox="0 0 10 10"><x:path d="M1 1h8v8H1z"/></x:svg>`,
    /root-not-svg/u,
  ],
  [
    "foreign-shape.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="urn:not-svg" width="10" height="10" viewBox="0 0 10 10"><x:path d="M1 1h8v8H1z"/></svg>`,
    /foreign-namespace-element/u,
  ],
  [
    "namespace-reset-shape.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><path xmlns="" d="M1 1h8v8H1z"/></svg>`,
    /foreign-namespace-element/u,
  ],
  [
    "mixed-svg-namespace-shape.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path xmlns="http://www.w3.org/2000/svg" d="M1 1h8v8H1z"/></svg>`,
    /foreign-namespace-element/u,
  ],
  [
    "data.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><image href="data:image/png;base64,AA=="/></svg>`,
    /embedded-raster-image/u,
  ],
  [
    "traversal.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><use href="%2e%2e/secret.svg#x"/></svg>`,
    /unsafe-path-reference/u,
  ],
  ["dimensions.svg", `<svg width="100%" height="0" viewBox="0 0 10 10"/>`, /invalid-dimensions/u],
  ["viewbox.svg", `<svg width="10" height="10" viewBox="0 0 -1 10"/>`, /invalid-viewbox/u],
  [
    "background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="100%" height="100%" fill="#fff"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "referenced-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><rect id="bg" width="10" height="10" fill="#fff"/></defs><use href="#bg"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "partial-fill-opacity-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff" fill-opacity="0.5"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "partial-color-alpha-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="rgba(255,255,255,0.5)"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "partial-ancestor-opacity-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g opacity="0.5"><rect width="10" height="10" fill="#fff"/></g></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "identity-transform-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff" transform="translate(0 0)"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "rounded-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" rx="0.001" fill="#fff"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "gradient-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="#fff"/><stop offset="1" stop-color="#ddd"/></linearGradient></defs><rect width="10" height="10" fill="url(#paint)"/></svg>`,
    /opaque-full-canvas-background/u,
  ],
  [
    "image.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><image href="#bitmap" width="10" height="10"/></svg>`,
    /embedded-raster-image/u,
  ],
  ["empty.svg", `<svg width="10" height="10" viewBox="0 0 10 10"/>`, /no-renderable-graphic/u],
  [
    "defs-only.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M0 0h10v10z"/></defs></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "off-canvas-circle.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="20" cy="20" r="2"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "off-canvas-rect.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect x="-20" y="-20" width="4" height="4"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "off-canvas-path.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M20 20h4v4h-4z"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "off-canvas-use.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M20 20h4v4h-4z"/></defs><use href="#mark"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-path.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "zero-path.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 1L1 1"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "open-unpainted-path.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 1L9 9"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "two-point-unpainted-polyline.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><polyline points="1 1 9 9"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-text.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><text>  </text></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "zero-rect.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect width="0" height="8"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "zero-circle.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="0"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "zero-line.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><line x1="2" y1="2" x2="2" y2="2"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "unresolved-use.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><use href="#missing"/></svg>`,
    /unresolved-use/u,
  ],
  [
    "encoded-use-fragment.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M1 1h8v8H1z"/></defs><use href="%23mark"/></svg>`,
    /nonlocal-reference/u,
  ],
  [
    "double-encoded-use-fragment.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M1 1h8v8H1z"/></defs><use href="%2523mark"/></svg>`,
    /nonlocal-reference/u,
  ],
  [
    "encoded-paint-fragment.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="#000"/></linearGradient></defs><circle cx="5" cy="5" r="4" fill="url(%23paint)"/></svg>`,
    /nonlocal-reference/u,
  ],
  [
    "unresolved-paint-fragment.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="url(#missing)"/></svg>`,
    /unresolved-fragment-reference/u,
  ],
  [
    "invalid-clip-target.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="#000"/></linearGradient></defs><circle cx="5" cy="5" r="4" clip-path="url(#paint)"/></svg>`,
    /invalid-fragment-target/u,
  ],
  [
    "empty-use-target.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="empty"/></defs><use href="#empty"/></svg>`,
    /empty-use-target/u,
  ],
  [
    "cyclic-use.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g></defs><use href="#a"/></svg>`,
    /cyclic-use-reference/u,
  ],
  [
    "zero-use-size.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><symbol id="mark" viewBox="0 0 10 10"><path d="M1 1h8v8H1z"/></symbol></defs><use href="#mark" width="0" height="10"/></svg>`,
    /zero-use-size/u,
  ],
];
