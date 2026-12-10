import assert from "node:assert/strict";
import path from "node:path";

const checkUtf16DeclarationRejection = ({ expectRun, fixture, svgValidator }) => {
  const utf16Doctype = fixture(
    "utf16-doctype.svg",
    Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from(
        `<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE svg><svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h1v1z"/></svg>`,
        "utf16le",
      ),
    ]),
  );

  expectRun(
    "UTF-16 DOCTYPE bypass rejection",
    "python3",
    [svgValidator, utf16Doctype],
    [1, /utf16-forbidden/u],
  );

  const utf16Entity = fixture(
    "utf16-entity.svg",
    Buffer.concat([
      Buffer.from([0xfe, 0xff]),
      Buffer.from(
        `<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE svg [<!ENTITY payload "x">]><svg width="10" height="10" viewBox="0 0 10 10"><text>&payload;</text></svg>`,
        "utf16le",
      ).swap16(),
    ]),
  );

  expectRun(
    "UTF-16 entity bypass rejection",
    "python3",
    [svgValidator, utf16Entity],
    [1, /utf16-forbidden/u],
  );
};

const checkNullAndInvalidUtf8 = ({ expectRun, fixture, svgValidator }) => {
  const nulSvg = fixture(
    "nul.svg",
    Buffer.from(`<svg width="10" height="10" viewBox="0 0 10 10">\0<path/></svg>`),
  );

  expectRun("NUL SVG rejection", "python3", [svgValidator, nulSvg], [1, /nul-byte/u]);

  const invalidUtf8 = fixture(
    "invalid-utf8.svg",
    Buffer.concat([
      Buffer.from(`<svg width="10" height="10" viewBox="0 0 10 10"><text>`),
      Buffer.from([0xff]),
      Buffer.from(`</text></svg>`),
    ]),
  );

  expectRun(
    "invalid UTF-8 SVG rejection",
    "python3",
    [svgValidator, invalidUtf8],
    [1, /invalid-utf8/u],
  );

  const misleadingDeclaration = fixture(
    "utf16-declaration.svg",
    `<?xml version="1.0" encoding="UTF-16"?><svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h1v1z"/></svg>`,
  );

  expectRun(
    "non-UTF-8 declaration rejection",
    "python3",
    [svgValidator, misleadingDeclaration],
    [1, /encoding-declaration/u],
  );
};

const checkFileSizeAndLocalPath = ({ expectRun, fixture, svgValidator, temp }) => {
  const oversizedSvg = fixture(
    "oversized.svg",
    Buffer.concat([
      Buffer.from(`<svg width="1" height="1" viewBox="0 0 1 1">`),
      Buffer.alloc(5 * 1024 * 1024, 0x20),
      Buffer.from(`</svg>`),
    ]),
  );

  expectRun("SVG file-size limit", "python3", [svgValidator, oversizedSvg], [1, /file-too-large/u]);
  expectRun(
    "SVG I/O exit",
    "python3",
    [svgValidator, path.join(temp, "missing.svg")],
    [2, /read-error/u],
  );
};

const windowsAbsoluteSvgPathIsClassifiedAsLocal = ({ run, svgValidator }) => {
  const result = run("python3", [
    svgValidator,
    String.raw`Z:\codex-validator-fixture\missing-logo.svg`,
  ]);

  assert.equal(result.status, 2, result.output);
  assert.match(result.output, /read-error/u);
  assert.doesNotMatch(result.output, /nonlocal-input/u);
};

const checkNonlocalSvgInputs = ({ expectRun, svgValidator }) => {
  for (const nonlocalInput of [
    "https://example.com/logo.svg",
    "data:image/svg+xml,%3Csvg%3E",
    "file:///tmp/logo.svg",
  ]) {
    expectRun(
      `SVG rejects nonlocal input ${nonlocalInput.split(":", 1)[0]}`,
      "python3",
      [svgValidator, nonlocalInput],
      [2, /nonlocal-input/u],
    );
  }
};

export const checkSvgEncoding = (context) => {
  checkUtf16DeclarationRejection(context);
  checkNullAndInvalidUtf8(context);
  checkFileSizeAndLocalPath(context);
  context.check("Windows absolute SVG path is classified as local", () =>
    windowsAbsoluteSvgPathIsClassifiedAsLocal(context),
  );
  checkNonlocalSvgInputs(context);
};
