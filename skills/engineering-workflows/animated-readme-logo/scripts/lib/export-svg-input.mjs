import { fail } from "./export-errors.mjs";
import { exportByteLimits } from "./export-recipe-limits.mjs";
import { assertLocalReferences, parseSvgDocument } from "./export-svg.mjs";

const MAX_FRAME_BYTES = exportByteLimits.frame;
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

const validFrameText = function validFrameText(svg) {
  return (
    svg !== Object(svg) && svg === String(svg) && Buffer.byteLength(svg, "utf-8") <= MAX_FRAME_BYTES
  );
};

export const assertSelfContainedSvg = function assertSelfContainedSvg(svg, width, height, label) {
  if (!validFrameText(svg)) {
    fail(
      "INVALID_FRAME",
      `${label} must return an SVG string no larger than ${MAX_FRAME_BYTES} bytes`,
    );
  }

  if (/\0/u.test(svg) || /<!DOCTYPE\b/iu.test(svg)) {
    fail("INVALID_FRAME", `${label} contains unsupported XML content`);
  }

  if (/<(?:script|foreignObject|iframe|object|embed|audio|video|canvas)\b/iu.test(svg)) {
    fail("INVALID_FRAME", `${label} contains active or unsupported content`);
  }

  const document = parseSvgDocument(svg, label, "INVALID_FRAME");
  assertLocalReferences(document, label, "INVALID_FRAME");

  const numericAttribute = (name) => {
    const value = document.root.attributes.get(name);

    return !value || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(value) ? null : Number(value);
  };

  if (numericAttribute("width") !== width || numericAttribute("height") !== height) {
    fail("INVALID_FRAME", `${label} must declare numeric ${width} by ${height} dimensions`);
  }
};

export const assertCanonicalSource = function assertCanonicalSource(svg) {
  if (Buffer.byteLength(svg, "utf-8") > MAX_SOURCE_BYTES) {
    fail("INVALID_SOURCE", `canonical SVG exceeds ${MAX_SOURCE_BYTES} bytes`);
  }

  if (/\0/u.test(svg) || /<!DOCTYPE\b/iu.test(svg)) {
    fail("INVALID_SOURCE", "canonical SVG contains unsupported XML content");
  }

  if (/<(?:script|foreignObject|iframe|object|embed|audio|video|canvas)\b/iu.test(svg)) {
    fail("INVALID_SOURCE", "canonical SVG contains active or unsupported content");
  }

  const document = parseSvgDocument(svg, "canonical SVG", "INVALID_SOURCE");
  assertLocalReferences(document, "canonical SVG", "INVALID_SOURCE");
};
