import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const rejectsAWrongPerFrameGifDelayDistribution = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  wrongDistributionGif,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "wrong-distribution-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace(
        'staticOutput: "assets/logo-static.png"',
        'staticOutput: "assets/wrong-distribution.png"',
      )
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "assets/wrong-distribution.gif"',
      )
      .replace("fps: 10", "fps: 12")
      .replace("frameCount: 2", "frameCount: 3"),
  );

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "wrong-distribution-recipe.mjs", "--json"],
    {
      cwd: temp,
      env: { ...exporterEnvironment, LOGO_EXPORT_GIF: wrongDistributionGif },
    },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_ANIMATED_GIF"/u);
  assert.equal(existsSync(path.join(exportAssets, "wrong-distribution.png")), false);
  assert.equal(existsSync(path.join(exportAssets, "wrong-distribution.gif")), false);
};

const preservesADestinationCreatedDuringRendering = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "commit-race-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace('staticOutput: "assets/logo-static.png"', 'staticOutput: "assets/race.png"')
      .replace('animatedOutput: "assets/logo-animated.gif"', 'animatedOutput: "assets/race.gif"'),
  );
  const staticOutput = path.join(exportAssets, "race.png");
  const animatedOutput = path.join(exportAssets, "race.gif");

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "commit-race-recipe.mjs", "--json"],
    {
      cwd: temp,
      env: {
        ...exporterEnvironment,
        LOGO_EXPORT_CONCURRENT_DESTINATION: animatedOutput,
      },
    },
  );

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"OUTPUT_ROLLBACK_INCOMPLETE"/u);
  assert.equal(existsSync(staticOutput), true);
  assert.equal(readFileSync(animatedOutput, "utf-8"), "concurrent-output");

  const retainedStages = readdirSync(exportAssets).filter((entry) =>
    entry.startsWith(".readme-logo-"),
  );

  assert.equal(retainedStages.length, 2);

  for (const entry of retainedStages) {
    rmSync(path.join(exportAssets, entry), { recursive: true, force: true });
  }
};

const prepareDirectoryReplacement = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "directory-race-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace(
        'staticOutput: "assets/logo-static.png"',
        'staticOutput: "assets/directory-race.png"',
      )
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "assets/directory-race.gif"',
      ),
  );
  const staticOutput = path.join(exportAssets, "directory-race.png");
  const animatedOutput = path.join(exportAssets, "directory-race.gif");
  writeFileSync(staticOutput, "prior-static-output");
  writeFileSync(animatedOutput, "prior-animated-output");

  const result = run(
    process.execPath,
    [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      "directory-race-recipe.mjs",
      "--replace",
      "--json",
    ],
    {
      cwd: temp,
      env: {
        ...exporterEnvironment,
        LOGO_EXPORT_CONCURRENT_DIRECTORY: animatedOutput,
      },
    },
  );

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"OUTPUT_ROLLBACK_INCOMPLETE"/u);

  return { animatedOutput };
};

const checkDirectoryReplacement = ({ exportAssets, animatedOutput }) => {
  assert.equal(
    readFileSync(path.join(animatedOutput, "keep.txt"), "utf-8"),
    "foreign-directory-output",
  );

  const retainedStages = readdirSync(exportAssets).filter((entry) =>
    entry.startsWith(".readme-logo-"),
  );

  assert.equal(retainedStages.length, 2);

  const staticStage = retainedStages.find((entry) =>
    entry.startsWith(".readme-logo-static-stage-"),
  );

  const animatedStage = retainedStages.find((entry) =>
    entry.startsWith(".readme-logo-animated-stage-"),
  );

  assert.equal(
    readFileSync(path.join(exportAssets, staticStage, "backup-directory-race.png"), "utf-8"),
    "prior-static-output",
  );
  assert.equal(existsSync(path.join(exportAssets, staticStage, "directory-race.png")), true);
  assert.equal(existsSync(path.join(exportAssets, animatedStage, "directory-race.gif")), true);

  for (const entry of retainedStages) {
    rmSync(path.join(exportAssets, entry), { recursive: true, force: true });
  }

  rmSync(animatedOutput, { recursive: true, force: true });
};

const preservesADirectoryThatReplacesTheSecondOutput = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  const { animatedOutput } = prepareDirectoryReplacement({
    run,
    exporterCli,
    temp,
    exportRoot,
    exportAssets,
    exporterEnvironment,
  });

  checkDirectoryReplacement({ exportAssets, animatedOutput });
};

export const checkPreservedOutputs = (context) => {
  context.check("README logo exporter rejects a wrong per-frame GIF delay distribution", () =>
    rejectsAWrongPerFrameGifDelayDistribution(context),
  );
  context.check("README logo exporter preserves a destination created during rendering", () =>
    preservesADestinationCreatedDuringRendering(context),
  );
  context.check("README logo exporter preserves a directory that replaces the second output", () =>
    preservesADirectoryThatReplacesTheSecondOutput(context),
  );
};
