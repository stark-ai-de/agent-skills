import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const acceptsFfmpegGifTimeBaseQuantization = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  fpsThreeGif,
  fpsTwelveGif,
  exporterEnvironment,
}) => {
  const baseRecipe = readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8");

  for (const { name, fps, frameCount, gif } of [
    { name: "fps-three", fps: 3, frameCount: 2, gif: fpsThreeGif },
    { name: "fps-twelve", fps: 12, frameCount: 3, gif: fpsTwelveGif },
  ]) {
    writeFileSync(
      path.join(exportRoot, `${name}-recipe.mjs`),
      baseRecipe
        .replace('staticOutput: "assets/logo-static.png"', `staticOutput: "assets/${name}.png"`)
        .replace(
          'animatedOutput: "assets/logo-animated.gif"',
          `animatedOutput: "assets/${name}.gif"`,
        )
        .replace("fps: 10", `fps: ${fps}`)
        .replace("frameCount: 2", `frameCount: ${frameCount}`),
    );

    const result = run(
      process.execPath,
      [exporterCli, "--root", exportRoot, "--recipe", `${name}-recipe.mjs`, "--json"],
      { cwd: temp, env: { ...exporterEnvironment, LOGO_EXPORT_GIF: gif } },
    );

    assert.equal(result.status, 0, result.output);
  }
};

export const checkQuantization = (context) => {
  context.check("README logo exporter accepts FFmpeg GIF time-base quantization", () =>
    acceptsFfmpegGifTimeBaseQuantization(context),
  );
};
