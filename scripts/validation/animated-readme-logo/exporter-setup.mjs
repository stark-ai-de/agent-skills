import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makeGif } from "./gif-fixtures.mjs";
import { makePng } from "./apng-fixtures.mjs";
import { pngChunk, pngIhdr } from "./png-fixtures.mjs";

const createExporterWorkspace = ({ fixture, temp }) => {
  const exportRoot = path.join(temp, "export-root");
  const exportAssets = path.join(exportRoot, "assets");
  const fakeTools = path.join(temp, "fake-export-tools");
  mkdirSync(exportAssets, { recursive: true });
  mkdirSync(fakeTools, { recursive: true });
  writeFileSync(
    path.join(exportRoot, "logo.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1" viewBox="0 0 2 1"><rect width="1" height="1" fill="#0764e6" /></svg>',
  );
  writeFileSync(
    path.join(exportRoot, "recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/logo-static.png",
  animatedOutput: "assets/logo-animated.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  preserveTransparency: true,
  renderFrame({ frameIndex, width, height }) {
    return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}" viewBox="0 0 2 1"><rect x="\${frameIndex}" width="1" height="1" fill="#0764e6" /></svg>\`;
  },
};\n`,
  );

  const exporterPng = fixture("exporter-static.png", makePng({ animated: false }));

  const pngWithoutImageData = fixture(
    "exporter-static-without-idat.png",
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngIhdr(2, 1),
      pngChunk("IEND"),
    ]),
  );

  return { exportRoot, exportAssets, fakeTools, exporterPng, pngWithoutImageData };
};

const createTimedGifFixturesAndRenderer = ({ fixture, temp, fakeTools }) => {
  const exporterGif = fixture(
    "exporter-animated.gif",
    makeGif({ animated: true, delayCentiseconds: 10 }),
  );

  const fpsThreeGif = fixture(
    "exporter-fps-3.gif",
    makeGif({ animated: true, frameDelaysCentiseconds: [33, 33] }),
  );

  const fpsTwelveGif = fixture(
    "exporter-fps-12.gif",
    makeGif({ animated: true, frameDelaysCentiseconds: [8, 9, 8] }),
  );

  const wrongDistributionGif = fixture(
    "exporter-wrong-distribution.gif",
    makeGif({ animated: true, frameDelaysCentiseconds: [9, 8, 8] }),
  );

  const wrongTimingGif = fixture("exporter-wrong-timing.gif", makeGif({ animated: true }));
  const exporterLog = path.join(temp, "exporter-tools.jsonl");
  const fakeRsvg = path.join(fakeTools, "rsvg-convert");
  const fakeFfmpeg = path.join(fakeTools, "ffmpeg");
  const fakeToolHeader = `#!${process.execPath}\n`;
  writeFileSync(
    fakeRsvg,
    `${fakeToolHeader}import { appendFileSync, copyFileSync, existsSync, symlinkSync } from "node:fs";
const args = process.argv.slice(2);
if (args.includes("--version")) {
  console.log("rsvg-convert fake-1.0");
} else {
  appendFileSync(process.env.LOGO_EXPORT_LOG, JSON.stringify({ tool: "rsvg", args, env: { LANG: process.env.LANG, LC_ALL: process.env.LC_ALL, SOURCE_DATE_EPOCH: process.env.SOURCE_DATE_EPOCH, TZ: process.env.TZ } }) + "\\n");
  const output = args[args.indexOf("--output") + 1];
  if (process.env.LOGO_EXPORT_RACE_PARENT && !existsSync(process.env.LOGO_EXPORT_RACE_PARENT)) {
    symlinkSync(process.env.LOGO_EXPORT_RACE_PARENT_FOREIGN, process.env.LOGO_EXPORT_RACE_PARENT, "dir");
  }
  copyFileSync(process.env.LOGO_EXPORT_PNG, output);
}
`,
  );

  return {
    exporterGif,
    fpsThreeGif,
    fpsTwelveGif,
    wrongDistributionGif,
    wrongTimingGif,
    exporterLog,
    fakeRsvg,
    fakeFfmpeg,
    fakeToolHeader,
  };
};

const createFfmpegFixture = ({ fakeRsvg, fakeFfmpeg, fakeToolHeader }) => {
  writeFileSync(
    fakeFfmpeg,
    `${fakeToolHeader}import { appendFileSync, copyFileSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const args = process.argv.slice(2);
if (args.includes("-version")) {
  console.log("ffmpeg fake-1.0");
} else if (args.includes("-filters")) {
  console.log(process.env.LOGO_EXPORT_MISSING_FILTERS === "1" ? " ... scale ..." : " ... palettegen ...\\n ... paletteuse ...");
} else if (args.includes("-muxers")) {
  console.log(" E  gif             CompuServe Graphics Interchange Format (GIF)");
} else if (args.includes("-encoders")) {
  console.log(" V..... gif             GIF image");
} else {
  const output = args.at(-1);
  appendFileSync(process.env.LOGO_EXPORT_LOG, JSON.stringify({ tool: "ffmpeg", args, env: { FFREPORT: process.env.FFREPORT } }) + "\\n");
  if (process.env.LOGO_EXPORT_FAIL_GIF === "1" && output.endsWith(".gif")) process.exit(9);
  if (process.env.LOGO_EXPORT_CONCURRENT_DESTINATION && output.endsWith(".gif")) writeFileSync(process.env.LOGO_EXPORT_CONCURRENT_DESTINATION, "concurrent-output");
  if (process.env.LOGO_EXPORT_CONCURRENT_DIRECTORY && output.endsWith(".gif")) {
    rmSync(process.env.LOGO_EXPORT_CONCURRENT_DIRECTORY, { recursive: true, force: true });
    mkdirSync(process.env.LOGO_EXPORT_CONCURRENT_DIRECTORY);
    writeFileSync(join(process.env.LOGO_EXPORT_CONCURRENT_DIRECTORY, "keep.txt"), "foreign-directory-output");
  }
  if (process.env.LOGO_EXPORT_SWAP_PARENT && output.endsWith(".gif")) {
    renameSync(process.env.LOGO_EXPORT_SWAP_PARENT, process.env.LOGO_EXPORT_SWAP_PARENT_BACKUP);
    symlinkSync(process.env.LOGO_EXPORT_SWAP_PARENT_FOREIGN, process.env.LOGO_EXPORT_SWAP_PARENT, "dir");
  }
  copyFileSync(output.endsWith(".gif") ? process.env.LOGO_EXPORT_GIF : process.env.LOGO_EXPORT_PNG, output);
}
`,
  );
  chmodSync(fakeRsvg, 0o755);
  chmodSync(fakeFfmpeg, 0o755);
};

export const prepareExporter = (context) => {
  Object.assign(context, createExporterWorkspace(context));
  Object.assign(context, createTimedGifFixturesAndRenderer(context));
  createFfmpegFixture(context);
};
