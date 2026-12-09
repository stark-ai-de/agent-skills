import { embeddedSvgHasUsableBounds } from "./render-svg-attributes.mjs";
import { validateSvgXml } from "./render-svg-parser.mjs";

const MAX_EMBEDDED_SVG_BYTES = 2 * 1024 * 1024;
const MAX_EMBEDDED_SVG_DEPTH = 4;
const MAX_EMBEDDED_SVG_TOTAL_BYTES = 8 * 1024 * 1024;

const ACTIVE_ELEMENTS = new Set([
  "animate",
  "animatemotion",
  "animatetransform",
  "audio",
  "base",
  "button",
  "embed",
  "form",
  "handler",
  "iframe",
  "input",
  "listener",
  "link",
  "meta",
  "object",
  "script",
  "select",
  "set",
  "source",
  "textarea",
  "track",
  "video",
]);

const HTML_RENDER_REFERENCE_ATTRIBUTES = new Set(["background", "poster", "src"]);

const CSS_RENDER_REFERENCE_ATTRIBUTES = new Set([
  "clip-path",
  "cursor",
  "fill",
  "filter",
  "marker-end",
  "marker-mid",
  "marker-start",
  "mask",
  "stroke",
  "style",
]);

const DATA_IMAGE_ELEMENTS = new Set(["feimage", "image", "img"]);

const localName = function localName(name) {
  return String(name)
    .slice(String(name).lastIndexOf(":") + 1)
    .toLowerCase();
};

const assertNoActiveUrlScheme = function assertNoActiveUrlScheme(reference) {
  const separator = String(reference).indexOf(":");

  if (separator === -1) {
    return;
  }

  const scheme = String(reference)
    .slice(0, separator)
    .split("")
    .filter((character) => character.codePointAt(0) > 32)
    .join("")
    .toLowerCase();

  if (scheme === "javascript" || scheme === "vbscript") {
    throw new Error("SVG contains an active URL scheme");
  }
};

const decodeEmbeddedSvgDataUrl = function decodeEmbeddedSvgDataUrl(parsed) {
  const { payload, base64 } = parsed;

  if (!payload || payload.length > MAX_EMBEDDED_SVG_BYTES * 4) {
    throw new Error("SVG embedded image data is empty or exceeds the size limit");
  }

  let bytes;

  try {
    if (base64) {
      if (
        payload.length % 4 === 1 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}(?:==)?|[A-Za-z0-9+/]{3}=?)?$/u.test(payload)
      ) {
        throw new Error("invalid base64");
      }

      bytes = Buffer.from(payload, "base64");
    } else if (payload.trimStart().startsWith("<")) {
      bytes = Buffer.from(payload, "utf-8");
    } else {
      if (/%(?![0-9A-Fa-f]{2})/u.test(payload)) {
        throw new Error("invalid percent encoding");
      }

      bytes = Buffer.from(decodeURIComponent(payload), "utf-8");
    }
  } catch {
    throw new Error("SVG embedded image data is not valid UTF-8 or encoded data");
  }

  if (!bytes.length || bytes.length > MAX_EMBEDDED_SVG_BYTES) {
    throw new Error("SVG embedded image data is empty or exceeds the size limit");
  }

  return bytes;
};

const inspectDataImageReference = function inspectDataImageReference(
  reference,
  depth,
  context,
  message,
) {
  const match = String(reference)
    .trim()
    .match(/^data:(?<metadata>[^,]*),(?<payload>.*)$/isu);

  if (!match) {
    throw new Error(message);
  }

  const parameters = match[1].split(";");
  const mediaType = parameters.shift()?.trim().toLowerCase();

  if (!mediaType?.startsWith("image/")) {
    throw new Error(message);
  }

  if (mediaType !== "image/svg+xml") {
    return;
  }

  const bytes = decodeEmbeddedSvgDataUrl({
    payload: match[2],
    base64: parameters.some((parameter) => parameter.trim().toLowerCase() === "base64"),
  });

  inspectEmbeddedSvg(bytes, depth + 1, context);
};

const assertCssIsSelfContained = function assertCssIsSelfContained(source, depth, context) {
  const css = String(source);

  if (["\\", "/*", "*/"].some((marker) => css.includes(marker))) {
    throw new Error("SVG CSS escapes and comments are not supported for rasterization");
  }

  if (/(?:^|[^A-Za-z0-9_-])(?:-webkit-)?image-set\s*\(/iu.test(css)) {
    throw new Error("SVG CSS image-set() values are not supported for rasterization");
  }

  if (/@import\b/iu.test(css)) {
    throw new Error("SVG imported stylesheets are not supported for rasterization");
  }

  for (const match of css.matchAll(/url\s*\(\s*(?<quote>["']?)(?<url>.*?)\k<quote>\s*\)/gisu)) {
    const reference = match[2].trim();
    assertNoActiveUrlScheme(reference);

    if (!reference || reference.startsWith("#")) {
      continue;
    }

    if (!/^data:/iu.test(reference)) {
      throw new Error("SVG contains an external CSS render asset");
    }

    inspectDataImageReference(
      reference,
      depth,
      context,
      "SVG contains an external CSS render asset",
    );
  }
};

const assertRenderReference = function assertRenderReference(
  reference,
  message,
  { allowImageData = false, depth = 0, context } = {},
) {
  const value = String(reference).trim();
  assertNoActiveUrlScheme(value);

  if (!value || value.startsWith("#")) {
    return;
  }

  if (allowImageData && /^data:/iu.test(value)) {
    inspectDataImageReference(value, depth, context, message);

    return;
  }

  throw new Error(message);
};

const inspectRasterElement = function inspectRasterElement({ name, attributes }, depth, context) {
  const elementName = localName(name);

  if (ACTIVE_ELEMENTS.has(elementName)) {
    throw new Error(`SVG contains an unsupported active content element: ${elementName}`);
  }

  for (const [rawName, value] of attributes) {
    const attributeName = localName(rawName);

    if (String(rawName).toLowerCase() === "xml:base") {
      throw new Error("SVG xml:base is not supported for rasterization");
    }

    if (attributeName.startsWith("on") && attributeName.length > 2) {
      throw new Error(`SVG contains an event handler attribute: ${rawName}`);
    }

    assertNoActiveUrlScheme(value);

    if (CSS_RENDER_REFERENCE_ATTRIBUTES.has(attributeName)) {
      assertCssIsSelfContained(value, depth, context);
    }

    if (attributeName === "srcset") {
      throw new Error("SVG contains an unsupported HTML source set");
    }

    if (attributeName === "href" && elementName !== "a") {
      assertRenderReference(value, "SVG contains an external image or symbol reference", {
        allowImageData: DATA_IMAGE_ELEMENTS.has(elementName),
        depth,
        context,
      });
    }

    if (HTML_RENDER_REFERENCE_ATTRIBUTES.has(attributeName)) {
      assertRenderReference(value, "SVG contains an external HTML render asset", {
        allowImageData: true,
        depth,
        context,
      });
    }
  }
};

export const inspectSvgSource = function inspectSvgSource(source, depth, context) {
  if (/<!DOCTYPE\b/iu.test(source)) {
    throw new Error("SVG DOCTYPE is not supported for rasterization");
  }

  return validateSvgXml(source, {
    onElement: (entry) => inspectRasterElement(entry, depth, context),
    onText: ({ text, parentName }) => {
      if (localName(parentName) === "style") {
        assertCssIsSelfContained(text, depth, context);
      }
    },
  });
};

const inspectEmbeddedSvg = function inspectEmbeddedSvg(bytes, depth, context) {
  if (depth > MAX_EMBEDDED_SVG_DEPTH) {
    throw new Error(`SVG embedded image nesting exceeds ${MAX_EMBEDDED_SVG_DEPTH} levels`);
  }

  context.embeddedBytes += bytes.length;

  if (context.embeddedBytes > MAX_EMBEDDED_SVG_TOTAL_BYTES) {
    throw new Error("SVG embedded image data exceeds the aggregate size limit");
  }

  let source;

  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("SVG embedded image data must use UTF-8 encoding");
  }

  const { rootAttributes } = inspectSvgSource(source, depth, context);

  if (!embeddedSvgHasUsableBounds(rootAttributes)) {
    throw new Error("SVG embedded image needs a positive viewBox or width and height");
  }
};
