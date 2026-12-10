import { decodeMarkdownEscapes } from "./visual-assertion-parse-common.mjs";

export const parseSvgPngDimensionsMatchAssertion = function parseSvgPngDimensionsMatchAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  if (parts.length !== 2) {
    throw new Error("svg_png_dimensions_match requires one SVG glob and one PNG glob");
  }

  return { raw, kind, glob, otherGlob: decodeMarkdownEscapes(parts[1]) };
};

export const parseSvgThemeAssertion = function parseSvgThemeAssertion({ raw, kind, glob, parts }) {
  const [, theme] = parts;

  if (parts.length !== 2 || !["light", "dark", "adaptive"].includes(theme)) {
    throw new Error(`${kind} requires light, dark, or adaptive after the artifact glob`);
  }

  return { raw, kind, glob, theme };
};

export const parseSvgTextAssertion = function parseSvgTextAssertion({ raw, kind, glob, parts }) {
  const text = parts.slice(1).join(" ");

  if (!text) {
    throw new Error(`${kind} requires text after the artifact glob`);
  }

  return { raw, kind, glob, text };
};
