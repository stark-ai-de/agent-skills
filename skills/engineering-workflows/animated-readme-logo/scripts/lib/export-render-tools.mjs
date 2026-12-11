import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import nodePath from "node:path";
import { fail } from "./export-errors.mjs";

const deterministicEnvironment = {
  ...process.env,
  LANG: "C",
  LC_ALL: "C",
  SOURCE_DATE_EPOCH: "0",
  TZ: "UTC",
};

delete deterministicEnvironment.FFREPORT;

export const frameName = function frameName(index, extension) {
  return `frame-${String(index).padStart(4, "0")}.${extension}`;
};

export const runTool = function runTool(command, arguments_, root) {
  const result = spawnSync(command, arguments_, {
    cwd: root,
    encoding: "utf-8",
    env: deterministicEnvironment,
    maxBuffer: 16 * 1024 * 1024,
    shell: false,
  });

  if (result.error) {
    const message = result.error.code === "ENOENT" ? "is unavailable" : `could not start`;
    fail(
      "MISSING_OR_BROKEN_TOOL",
      `${command} ${message}; inspect references/local-tooling.md before proposing an installation`,
      "tool",
    );
  }

  if (result.status !== 0) {
    fail("TOOL_FAILED", `${command} exited with status ${result.status ?? "unknown"}`, "tool");
  }

  return result.stdout.trim();
};

const publicToolVersion = function publicToolVersion(command, value) {
  const version = value.match(/\b\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?\b/u)?.[0];

  return version ? `${command} ${version}` : `${command} available`;
};

const verifyFfmpegCapabilities = function verifyFfmpegCapabilities(root) {
  const filters = runTool("ffmpeg", ["-hide_banner", "-filters"], root);
  const muxers = runTool("ffmpeg", ["-hide_banner", "-muxers"], root);
  const encoders = runTool("ffmpeg", ["-hide_banner", "-encoders"], root);

  if (!/\bpalettegen\b/u.test(filters) || !/\bpaletteuse\b/u.test(filters)) {
    fail("MISSING_TOOL_CAPABILITY", "ffmpeg lacks the palettegen or paletteuse filter", "tool");
  }

  if (!/^\s*E\s+gif\b/mu.test(muxers)) {
    fail("MISSING_TOOL_CAPABILITY", "ffmpeg lacks the GIF muxer", "tool");
  }

  if (!/^\s*V\S*\s+gif\b/mu.test(encoders)) {
    fail("MISSING_TOOL_CAPABILITY", "ffmpeg lacks the GIF encoder", "tool");
  }
};

export const inspectRenderTools = function inspectRenderTools(root) {
  const rsvgVersion = publicToolVersion(
    "rsvg-convert",
    runTool("rsvg-convert", ["--version"], root),
  );

  const ffmpegVersion = publicToolVersion("ffmpeg", runTool("ffmpeg", ["-version"], root));
  verifyFfmpegCapabilities(root);

  return { rsvgVersion, ffmpegVersion };
};

export const renderPngFrames = function renderPngFrames(
  root,
  config,
  verifiedFrames,
  runDirectory,
) {
  for (let frameIndex = 0; frameIndex < verifiedFrames.length; frameIndex += 1) {
    const svgPath = nodePath.join(runDirectory, frameName(frameIndex, "svg"));
    const pngPath = nodePath.join(runDirectory, frameName(frameIndex, "png"));
    writeFileSync(svgPath, verifiedFrames[frameIndex], "utf-8");
    runTool(
      "rsvg-convert",
      [
        "--format",
        "png",
        "--width",
        String(config.width),
        "--height",
        String(config.height),
        "--output",
        pngPath,
        svgPath,
      ],
      root,
    );
  }
};
