import { spawnSync } from "node:child_process";
import path from "node:path";
import { MAX_PNG_DIMENSION } from "./visual-png-header.mjs";

const SVG_INSPECTION_TIMEOUT_MS = 5000;

const parseInspectionJson = (output) => {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`invalid SVG inspection output: ${error.message}`, { cause: error });
  }
};

const numericMetric = (value) => Number(value) || 0;

const normalizeInspection = (parsed) => ({
  visibleText: parsed.visible_text || "",
  visibleGraphics: numericMetric(parsed.visible_graphics),
  renderableGraphics: numericMetric(parsed.renderable_graphics),
  embeddedSvgImages: numericMetric(parsed.embedded_svg_images),
  embeddedRasterImages: numericMetric(parsed.embedded_raster_images),
  externalReferences: numericMetric(parsed.external_references),
  unsupportedImages: numericMetric(parsed.unsupported_images),
  flowAnimation: Boolean(parsed.flow_animation),
  theme: parsed.theme || "",
  canvasWidth: numericMetric(parsed.canvas_width),
  canvasHeight: numericMetric(parsed.canvas_height),
  size: numericMetric(parsed.size),
});

const readSvgInspection = (result, timeout) => {
  if (result.error?.code === "ETIMEDOUT") {
    throw new Error(`SVG inspection exceeded ${timeout}ms timeout`);
  }

  if (result.error) {
    throw new Error(`python3 XML parser failed: ${result.error.message}`, { cause: result.error });
  }

  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "invalid SVG XML").trim();

    throw new Error(detail);
  }

  return normalizeInspection(parseInspectionJson(result.stdout));
};

export const svgInfo = (file) => {
  const script = path.join(import.meta.dirname, "visual-svg-inspect.py");

  const result = spawnSync("python3", [script, file, String(MAX_PNG_DIMENSION)], {
    encoding: "utf-8",
    maxBuffer: 1024 * 1024,
    timeout: SVG_INSPECTION_TIMEOUT_MS,
  });

  return readSvgInspection(result, SVG_INSPECTION_TIMEOUT_MS);
};
