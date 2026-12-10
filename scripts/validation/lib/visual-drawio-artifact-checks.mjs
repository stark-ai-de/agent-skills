import { hashBytes } from "../../lib/canonical-json.mjs";
import { assertDrawioSelfContainedSvg, assertDrawioValid } from "./visual-drawio-validation.mjs";

export const evaluateDrawioValid = function evaluateDrawioValid({ assertion, matches }) {
  for (const { file } of matches) {
    assertDrawioValid(file, assertion.options);
  }
};

export const evaluateDrawioEmbedsSvgSha256 = function evaluateDrawioEmbedsSvgSha256({
  assertion,
  matches,
}) {
  for (const { file, rel } of matches) {
    const report = assertDrawioValid(file);
    const pages = Array.isArray(report.pages) ? report.pages : [];
    const hashes = new Set(pages.flatMap((page) => page.embedded_svg_sha256s || []));

    if (!hashes.has(assertion.sha256)) {
      throw new Error(`${assertion.raw}: ${rel} does not embed the expected SVG bytes`);
    }

    if (assertion.cellId) {
      const cellHashes = new Set(pages.flatMap((page) => page.embedded_svg_cell_sha256s || []));
      const expectedCellHash = hashBytes(`${assertion.cellId}\0${assertion.sha256}`);

      if (!cellHashes.has(expectedCellHash)) {
        throw new Error(
          `${assertion.raw}: ${rel} does not bind the expected SVG bytes to the requested cell`,
        );
      }
    }
  }
};

export const evaluateDrawioSelfContainedSvg = function evaluateDrawioSelfContainedSvg({ matches }) {
  for (const { file } of matches) {
    assertDrawioSelfContainedSvg(file);
  }
};

export const evaluateDrawioNativeStencilsEqual = function evaluateDrawioNativeStencilsEqual({
  assertion,
  matches,
}) {
  if (matches.length < 2) {
    throw new Error(`${assertion.raw}: requires at least two matching draw.io artifacts`);
  }

  let baseline = null;
  let baselineRel = null;

  for (const { file, rel } of matches) {
    const report = assertDrawioValid(file);

    const identities = (Array.isArray(report.pages) ? report.pages : [])
      .flatMap((page) => page.native_stencil_identity_sha256s || [])
      .toSorted();

    if (identities.length === 0) {
      throw new Error(`${assertion.raw}: ${rel} contains no native stencils`);
    }

    if (baseline === null) {
      baseline = identities;
      baselineRel = rel;
      continue;
    }

    const expected = baseline;

    if (
      identities.length !== expected.length ||
      identities.some((digest, index) => digest !== expected[index])
    ) {
      throw new Error(
        `${assertion.raw}: ${rel} native stencil identities differ from ${baselineRel}`,
      );
    }
  }
};
