import assert from "node:assert/strict";

const checkMinimalValidSvg = ({ expectRun, fixture, svgValidator }) => {
  const validSvg = fixture(
    "valid.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs><linearGradient id="paint"><stop stop-color="#ff3050"/><stop offset="1" stop-color="#2450ee"/></linearGradient></defs>
  <circle cx="32" cy="32" r="24" fill="url(#paint)"/>
</svg>`,
  );

  expectRun("valid SVG", "python3", [svgValidator, validSvg], [0, /VALID SVG:/u]);

  return { validSvg };
};

const validSvgJson = ({ run, svgValidator, validSvg }) => {
  const result = run("python3", [svgValidator, "--json", validSvg]);
  assert.equal(result.status, 0, result.output);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.viewBox, [0, 0, 64, 64]);
};

const checkUtf8AndLocalReferences = ({ expectRun, fixture, svgValidator }) => {
  const bomSvg = fixture(
    "utf8-bom.svg",
    Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from(
        `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`,
      ),
    ]),
  );

  expectRun("UTF-8 BOM SVG", "python3", [svgValidator, bomSvg], [0, /VALID SVG:/u]);

  const declaredUtf8Svg = fixture(
    "utf8-declaration.svg",
    `<?xml version="1.0" encoding="UTF-8"?><svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h1v1z"/></svg>`,
  );

  expectRun(
    "UTF-8 XML declaration",
    "python3",
    [svgValidator, declaredUtf8Svg],
    [0, /VALID SVG:/u],
  );

  const validUseSvg = fixture(
    "valid-use.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M1 1h8v8H1z"/></defs><use href="#mark"/></svg>`,
  );

  expectRun(
    "same-document use with defs geometry",
    "python3",
    [svgValidator, validUseSvg],
    [0, /VALID SVG:/u],
  );

  const validLocalCssReferenceSvg = fixture(
    "valid-local-css-reference.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="#123456"/><stop offset="1" stop-color="#abcdef"/></linearGradient></defs><circle cx="5" cy="5" r="4" style="fill:url(#paint)"/></svg>`,
  );

  expectRun(
    "literal local CSS fragment reference",
    "python3",
    [svgValidator, validLocalCssReferenceSvg],
    [0, /VALID SVG:/u],
  );
};

const checkClipAndHiddenBackgrounds = ({ expectRun, fixture, svgValidator }) => {
  const validClipBackgroundSvg = fixture(
    "valid-clip-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><clipPath id="canvas-clip"><rect width="100%" height="100%"/></clipPath></defs><circle cx="5" cy="5" r="4" clip-path="url(#canvas-clip)"/><circle cx="5" cy="5" r="2"/></svg>`,
  );

  expectRun(
    "full-canvas rect inside clipPath is non-rendering",
    "python3",
    [svgValidator, validClipBackgroundSvg],
    [0, /VALID SVG:/u],
  );

  const validHiddenBackgroundSvg = fixture(
    "valid-hidden-background.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g display="none"><rect width="100%" height="100%" fill="#fff"/></g><circle cx="5" cy="5" r="4"/></svg>`,
  );

  expectRun(
    "hidden full-canvas rect is non-rendering",
    "python3",
    [svgValidator, validHiddenBackgroundSvg],
    [0, /VALID SVG:/u],
  );
};

const checkPaintAndMakeSharedUseGraph = ({ expectRun, fixture, svgValidator }) => {
  for (const [name, markup, label] of [
    [
      "valid-inherited-transparent-background.svg",
      `<svg width="10" height="10" viewBox="0 0 10 10"><g fill-opacity="0"><rect width="10" height="10" fill="#fff"/></g><circle cx="5" cy="5" r="4"/></svg>`,
      "inherited zero fill opacity is not an opaque background",
    ],
    [
      "valid-inherited-no-fill-background.svg",
      `<svg width="10" height="10" viewBox="0 0 10 10"><g fill="none"><rect width="10" height="10"/></g><circle cx="5" cy="5" r="4"/></svg>`,
      "inherited no-fill is not an opaque background",
    ],
    [
      "valid-style-transparent-background.svg",
      `<svg width="10" height="10" viewBox="0 0 10 10"><g style="fill-opacity: 0"><rect width="10" height="10" fill="#fff"/></g><circle cx="5" cy="5" r="4"/></svg>`,
      "style-inherited transparency is not an opaque background",
    ],
  ]) {
    expectRun(label, "python3", [svgValidator, fixture(name, markup)], [0, /VALID SVG:/u]);
  }

  const sharedUseDefinitions = [
    '<g id="g0"><circle cx="5" cy="5" r="2"/></g>',
    ...Array.from(
      { length: 22 },
      (_, index) => `<g id="g${index + 1}"><use href="#g${index}"/><use href="#g${index}"/></g>`,
    ),
  ].join("");

  const sharedUseDagSvg = fixture(
    "shared-use-dag.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs>${
      sharedUseDefinitions
    }</defs><use href="#g22"/></svg>`,
  );

  return { sharedUseDagSvg };
};

const checkSharedUseGraphAndTransformedVisibility = ({
  expectRun,
  fixture,
  svgValidator,
  sharedUseDagSvg,
}) => {
  expectRun(
    "shared use DAG remains bounded",
    "python3",
    [svgValidator, sharedUseDagSvg],
    [0, /VALID SVG:/u],
  );

  for (const [name, markup, label] of [
    [
      "valid-transformed-off-canvas-circle.svg",
      `<svg width="10" height="10" viewBox="0 0 10 10"><g transform="translate(-20 -20)"><circle cx="22" cy="22" r="2"/></g></svg>`,
      "transformed geometry remains conservatively renderable",
    ],
    [
      "valid-translated-use.svg",
      `<svg width="10" height="10" viewBox="0 0 10 10"><defs><path id="mark" d="M20 20h4v4h-4z"/></defs><use href="#mark" x="-20" y="-20"/></svg>`,
      "use translation preserves referenced resource bounds",
    ],
  ]) {
    expectRun(label, "python3", [svgValidator, fixture(name, markup)], [0, /VALID SVG:/u]);
  }
};

export const checkValidSvg = (context) => {
  Object.assign(context, checkMinimalValidSvg(context));
  context.check("valid SVG JSON", () => validSvgJson(context));
  checkUtf8AndLocalReferences(context);
  checkClipAndHiddenBackgrounds(context);
  Object.assign(context, checkPaintAndMakeSharedUseGraph(context));
  checkSharedUseGraphAndTransformedVisibility(context);
};
