import nodePath from "node:path";
import { runTool } from "./export-render-tools.mjs";

const createPalette = function createPalette(root, config, { inputPattern, palette }) {
  runTool(
    "ffmpeg",
    [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-filter_threads",
      "1",
      "-threads",
      "1",
      "-framerate",
      String(config.fps),
      "-start_number",
      "0",
      "-i",
      inputPattern,
      "-vf",
      `palettegen=max_colors=${config.gifMaxColors}:reserve_transparent=${config.preserveTransparency ? 1 : 0}:stats_mode=diff`,
      "-frames:v",
      "1",
      "-update",
      "1",
      palette,
    ],
    root,
  );
};

const encodeGif = function encodeGif(root, config, { inputPattern, palette, generatedAnimated }) {
  runTool(
    "ffmpeg",
    [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-filter_complex_threads",
      "1",
      "-threads",
      "1",
      "-framerate",
      String(config.fps),
      "-start_number",
      "0",
      "-i",
      inputPattern,
      "-i",
      palette,
      "-filter_complex",
      "[0:v][1:v]paletteuse=dither=none:diff_mode=none:alpha_threshold=128",
      "-frames:v",
      String(config.frameCount),
      "-an",
      "-map_metadata",
      "-1",
      "-loop",
      "0",
      "-gifflags",
      "0",
      "-bitexact",
      generatedAnimated,
    ],
    root,
  );
};

export const renderAnimatedGif = function renderAnimatedGif(root, config, runDirectory) {
  const paths = {
    palette: nodePath.join(runDirectory, "palette.png"),
    inputPattern: nodePath.join(runDirectory, "frame-%04d.png"),
    generatedAnimated: nodePath.join(runDirectory, "generated-animated.gif"),
  };

  createPalette(root, config, paths);
  encodeGif(root, config, paths);

  return paths.generatedAnimated;
};
