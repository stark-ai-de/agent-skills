#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { validatePng } from "./lib/render-png.mjs";
import { inspectSvgSource } from "./lib/raster-svg-safety.mjs";
import {
  isolatedBrowserProfile,
  probeBrowserVersion,
  publishNoClobber,
  runBrowser,
} from "./lib/raster-browser.mjs";

const MAX_SVG_BYTES = 32 * 1024 * 1024;
const MAX_DIMENSION = 32_768;
const MAX_PIXELS = 16_000_000;
const FIXED_THEMES = new Set(["light", "dark"]);

const USAGE = `Usage: node scripts/rasterize-themed-svg.mjs input.light.svg output.light.png --browser <absolute-chrome-chromium-or-edge-path>

Rasterizes one fixed-theme SVG through a local Chromium-family browser.
The input must declare exactly one root color-scheme (light or dark), have bounded dimensions,
and contain no active content or remotely loaded render assets. The output is validated and installed no-clobber.`;

export const parseArgs = function parseArgs(argv) {
  let input = null;
  let output = null;
  let browser = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (["--help", "-h"].includes(arg)) {
      return { help: true, input, output, browser };
    }

    if (arg === "--browser") {
      index += 1;
      browser = argv[index];

      if (!browser) {
        throw new Error("--browser requires an absolute executable path");
      }

      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown argument: ${arg}`);
    }

    if (!input) {
      input = arg;
    } else if (output) {
      throw new Error(`Unexpected extra input: ${arg}`);
    } else {
      output = arg;
    }
  }

  return { help: false, input, output, browser };
};

const parseDimension = function parseDimension(value, label) {
  const match = String(value || "")
    .trim()
    .match(/^(?<dimension>\d+(?:\.\d+)?)(?:px)?$/u);

  if (!match) {
    throw new Error(`SVG ${label} must be a positive px dimension`);
  }

  const dimension = Math.ceil(Number(match[1]));

  if (!Number.isSafeInteger(dimension) || dimension <= 0 || dimension > MAX_DIMENSION) {
    throw new Error(`SVG ${label} exceeds the ${MAX_DIMENSION}px raster limit`);
  }

  return dimension;
};

const cssDeclarations = function cssDeclarations(style) {
  const source = String(style || "");
  const declarations = [];
  let start = 0;
  let quote = null;
  let parentheses = 0;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (quote) {
      if (character === quote) {
        quote = null;
      }

      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "(") {
      parentheses += 1;
    } else if (character === ")") {
      if (parentheses === 0) {
        throw new Error("SVG root style contains malformed CSS syntax");
      }

      parentheses -= 1;
    } else if (character === ";" && parentheses === 0) {
      declarations.push(source.slice(start, index));
      start = index + 1;
    }
  }

  if (quote || parentheses !== 0) {
    throw new Error("SVG root style contains malformed CSS syntax");
  }

  declarations.push(source.slice(start));

  return declarations
    .values()
    .map((part) => part.trim())
    .filter(Boolean)
    .toArray();
};

const rootTheme = function rootTheme(style) {
  const schemes = cssDeclarations(style)
    .map((part) =>
      part
        .match(/^color-scheme\s*:\s*(?<scheme>.+)$/iu)?.[1]
        ?.trim()
        .toLowerCase(),
    )
    .filter(Boolean);

  if (schemes.length !== 1) {
    throw new Error("SVG root must declare exactly one color-scheme");
  }

  const tokens = schemes[0].split(/\s+/u).filter(Boolean);

  if (tokens.length !== 1 || !FIXED_THEMES.has(tokens[0])) {
    throw new Error("SVG root color-scheme must be fixed light or fixed dark");
  }

  return tokens[0];
};

export const inspectThemedSvg = function inspectThemedSvg(source) {
  if (Buffer.byteLength(source, "utf-8") > MAX_SVG_BYTES) {
    throw new Error(`SVG exceeds the ${MAX_SVG_BYTES}-byte inspection limit`);
  }

  const { rootAttributes: attributes } = inspectSvgSource(source, 0, { embeddedBytes: 0 });

  if (!attributes) {
    throw new Error("SVG root element is missing");
  }

  const width = parseDimension(attributes.get("width"), "width");
  const height = parseDimension(attributes.get("height"), "height");

  if (width * height > MAX_PIXELS) {
    throw new Error(`SVG exceeds the ${MAX_PIXELS}-pixel raster limit`);
  }

  return {
    theme: rootTheme(attributes.get("style")),
    width,
    height,
  };
};

export const findBrowser = function findBrowser(configured = null) {
  if (!configured || !path.isAbsolute(configured)) {
    return null;
  }

  let browser;

  try {
    browser = fs.realpathSync(configured);

    if (!fs.statSync(browser).isFile()) {
      return null;
    }

    fs.accessSync(browser, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK);
  } catch {
    return null;
  }

  return probeBrowserVersion(browser) ? browser : null;
};

const prepareRasterization = (args) => {
  const input = fs.realpathSync(args.input);
  const inputStat = fs.statSync(input);

  if (!inputStat.isFile() || inputStat.size <= 0 || inputStat.size > MAX_SVG_BYTES) {
    throw new Error(`input must be a nonempty SVG no larger than ${MAX_SVG_BYTES} bytes`);
  }

  if (path.extname(input).toLowerCase() !== ".svg") {
    throw new Error("input must end in .svg");
  }

  const source = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(input));
  const inspection = inspectThemedSvg(source);

  const requestedOutput = path.resolve(args.output);

  if (path.extname(requestedOutput).toLowerCase() !== ".png") {
    throw new Error("output must end in .png");
  }

  const outputParent = fs.realpathSync(path.dirname(requestedOutput));
  const output = path.join(outputParent, path.basename(requestedOutput));

  if (fs.existsSync(output)) {
    throw new Error(`refusing to replace existing output: ${output}`);
  }

  const browser = findBrowser(args.browser || process.env.SVG_RASTER_BROWSER);

  if (!browser) {
    throw new Error(
      "the pinned browser must be an absolute executable path to Chrome, Chromium, or Edge",
    );
  }

  return { source, inspection, outputParent, output, browser };
};

const main = function main() {
  let args;

  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error(USAGE);
    process.exitCode = 2;

    return;
  }

  if (args.help) {
    console.log(USAGE);

    return;
  }

  if (!args.input || !args.output || (!args.browser && !process.env.SVG_RASTER_BROWSER)) {
    console.error(
      "input SVG, output PNG, and a pinned browser (--browser or SVG_RASTER_BROWSER) are required",
    );
    console.error(USAGE);
    process.exitCode = 2;

    return;
  }

  let stagingDirectory = null;
  let browserProfile = null;

  try {
    const { source, inspection, outputParent, output, browser } = prepareRasterization(args);
    stagingDirectory = fs.mkdtempSync(path.join(outputParent, ".themed-svg-raster-"));
    const stagedSvg = path.join(stagingDirectory, "input.svg");
    const stagedPng = path.join(stagingDirectory, "output.png");
    browserProfile = isolatedBrowserProfile(browser, stagingDirectory);
    fs.writeFileSync(stagedSvg, source, { encoding: "utf-8", flag: "wx" });
    runBrowser(browser, {
      input: stagedSvg,
      output: stagedPng,
      profile: browserProfile,
      width: inspection.width,
      height: inspection.height,
    });
    const png = validatePng(stagedPng, { includeDimensions: true });

    if (png.width !== inspection.width || png.height !== inspection.height) {
      throw new Error(
        `browser PNG dimensions ${png.width}x${png.height} do not match SVG ${inspection.width}x${inspection.height}`,
      );
    }

    publishNoClobber(stagedPng, output);
    console.log(`fixed theme: ${inspection.theme}`);
    console.log(`PNG: ${output}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (browserProfile) {
      fs.rmSync(browserProfile, { recursive: true, force: true });
    }

    if (stagingDirectory) {
      fs.rmSync(stagingDirectory, { recursive: true, force: true });
    }
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
