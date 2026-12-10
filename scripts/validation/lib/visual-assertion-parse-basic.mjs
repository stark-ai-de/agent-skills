import { parseKeyValues, decodeMarkdownEscapes } from "./visual-assertion-parse-common.mjs";

export const parseGlobOnlyAssertion = function parseGlobOnlyAssertion({ raw, kind, glob, parts }) {
  if (parts.length !== 1) {
    throw new Error(`${kind} accepts only an artifact glob`);
  }

  return { raw, kind, glob };
};

export const parseMarkdownReferenceAssertion = function parseMarkdownReferenceAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  const target = decodeMarkdownEscapes(parts[1] || "");

  if (
    parts.length !== 2 ||
    !target ||
    target.length > 512 ||
    [...target].some((char) => char.codePointAt(0) < 32)
  ) {
    throw new Error(`${kind} requires one control-free Markdown target after the artifact glob`);
  }

  return { raw, kind, glob, target };
};

export const parsePngDimensionsAssertion = function parsePngDimensionsAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  const options = parseKeyValues(parts.slice(1));

  if (!options.min_width || !options.min_height) {
    throw new Error("png_dimensions requires min_width=<px> and min_height=<px>");
  }

  return { raw, kind, glob, options };
};

export const parsePngNonblankAssertion = function parsePngNonblankAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  const options = parseKeyValues(parts.slice(1));

  return { raw, kind, glob, options: { min_size: options.min_size || 1024 } };
};

export const parsePngPixelsDifferAssertion = function parsePngPixelsDifferAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  if (parts.length < 2) {
    throw new Error(
      "png_pixels_differ requires two artifact globs and optional min_changed_basis_points=<1-10000>",
    );
  }

  const options = parseKeyValues(parts.slice(2));

  for (const name of Object.keys(options)) {
    if (name !== "min_changed_basis_points") {
      throw new Error(`png_pixels_differ does not support option ${name}`);
    }
  }

  const hasMinChangedBasisPoints = Object.hasOwn(options, "min_changed_basis_points");
  const minChangedBasisPoints = hasMinChangedBasisPoints ? options.min_changed_basis_points : 0;

  if (hasMinChangedBasisPoints && (minChangedBasisPoints < 1 || minChangedBasisPoints > 10_000)) {
    throw new Error("png_pixels_differ min_changed_basis_points must be between 1 and 10000");
  }

  return {
    raw,
    kind,
    glob,
    otherGlob: decodeMarkdownEscapes(parts[1]),
    minChangedBasisPoints,
  };
};
