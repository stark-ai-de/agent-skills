import { runDrawioValidator } from "./visual-drawio-process.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const appendOptions = function appendOptions(args, options) {
  if (options.animation_on) {
    args.push("--animation", "on");
  } else if (options.animation_off) {
    args.push("--animation", "off");
  }

  if (options.self_contained_svg) {
    args.push("--require-self-contained-images");
  }

  if (options.uncompressed) {
    args.push("--require-uncompressed");
  }
};

const verifyAnimation = function verifyAnimation(parsed, options) {
  if (options.animation_on) {
    const pages = Array.isArray(parsed.pages) ? parsed.pages : [];

    const directedFlowEdges = pages.reduce(
      (total, page) => total + Number(page?.directed_flow_edges || 0),
      0,
    );

    const animatedEdges = pages.reduce(
      (total, page) => total + Number(page?.animated_edges || 0),
      0,
    );

    if (directedFlowEdges < 1) {
      throw new Error(
        "drawio_valid animation_on=1 requires at least one directed semantic flow edge",
      );
    }

    if (animatedEdges < 1) {
      throw new Error("drawio_valid animation_on=1 requires at least one flowAnimation=1 edge");
    }
  }

  if (
    options.animation_on &&
    parsed.pages?.some((page) =>
      page.warnings?.some(
        (warning) =>
          String(warning).includes("static edge role") &&
          String(warning).includes("should not use flowAnimation=1"),
      ),
    )
  ) {
    throw new Error("draw.io artifact animates a structural/static edge role");
  }
};

const verifyPageCount = function verifyPageCount(parsed, options) {
  if (
    options.min_pages &&
    (!Array.isArray(parsed.pages) || parsed.pages.length < options.min_pages)
  ) {
    throw new Error(
      `draw.io artifact has ${parsed.pages?.length || 0} page(s), expected at least ${options.min_pages}`,
    );
  }
};

const verifyAdaptiveColors = function verifyAdaptiveColors(parsed, options) {
  if (
    options.adaptive_colors &&
    (parsed.adaptive_colors !== true ||
      !Array.isArray(parsed.pages) ||
      parsed.pages.length === 0 ||
      parsed.pages.some((page) => page?.adaptive_colors !== true))
  ) {
    throw new Error('draw.io artifact does not set adaptiveColors="auto" on every page');
  }
};

const verifyReport = function verifyReport(parsed, options) {
  verifyPageCount(parsed, options);
  verifyAdaptiveColors(parsed, options);
  verifyAnimation(parsed, options);

  if (options.min_native_stencils) {
    const pages = Array.isArray(parsed.pages) ? parsed.pages : [];

    const nativeStencilCount = pages.reduce(
      (total, page) =>
        total +
        (Array.isArray(page?.native_stencil_cell_id_sha256s)
          ? page.native_stencil_cell_id_sha256s.length
          : 0),
      0,
    );

    if (nativeStencilCount < options.min_native_stencils) {
      throw new Error(
        `draw.io artifact has ${nativeStencilCount} native stencil cell(s), expected at least ${options.min_native_stencils}`,
      );
    }
  }
};

export const assertDrawioSelfContainedSvg = function assertDrawioSelfContainedSvg(file) {
  runDrawioValidator([file, "--require-self-contained-images", "--require-uncompressed"]);
};

export const assertDrawioValid = function assertDrawioValid(file, options = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-visual-report-"));
  const report = path.join(temp, "report.json");
  const args = [file, "--json", report];

  appendOptions(args, options);

  try {
    runDrawioValidator(args);

    let parsed;

    try {
      parsed = JSON.parse(fs.readFileSync(report, "utf-8"));
    } catch (error) {
      throw new Error(`draw.io validator did not produce a valid report: ${error.message}`, {
        cause: error,
      });
    }

    verifyReport(parsed, options);

    return parsed;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
