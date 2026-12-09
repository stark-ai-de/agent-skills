import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

const rejectsGifTimingThatDisagreesWithRecipeFps = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  wrongTimingGif,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "wrong-timing-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace('staticOutput: "assets/logo-static.png"', 'staticOutput: "assets/wrong-timing.png"')
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "assets/wrong-timing.gif"',
      ),
  );

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "wrong-timing-recipe.mjs", "--json"],
    {
      cwd: temp,
      env: { ...exporterEnvironment, LOGO_EXPORT_GIF: wrongTimingGif },
    },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_ANIMATED_GIF"/u);
  assert.equal(existsSync(path.join(exportAssets, "wrong-timing.png")), false);
  assert.equal(existsSync(path.join(exportAssets, "wrong-timing.gif")), false);
};

const redactsAnInvalidAbsoluteRecipeArgument = ({ run, exporterCli, temp, exportRoot }) => {
  const privateRecipe = path.join(temp, "private-recipe.mjs");

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    privateRecipe,
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 1, result.output);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.recipe, null);
  assert.doesNotMatch(result.stdout, new RegExp(privateRecipe.replaceAll("\\", "\\\\"), "u"));
};

const rejectsRootEscape = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(
    path.join(exportRoot, "unsafe-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'animatedOutput: "assets/logo-animated.gif"',
      'animatedOutput: "../escaped.gif"',
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "unsafe-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"ROOT_ESCAPE"/u);
};

const checkSymlinkedSource = ({ run, exporterCli, temp, exportRoot }) => {
  const outside = path.join(temp, "outside-export-root");
  mkdirSync(outside);
  writeFileSync(
    path.join(outside, "outside.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="2" height="1" /></svg>',
  );
  symlinkSync(path.join(outside, "outside.svg"), path.join(exportRoot, "linked-source.svg"));
  symlinkSync(outside, path.join(exportRoot, "linked-output"));
  writeFileSync(path.join(outside, "outside-recipe.mjs"), "export default {};\n");
  symlinkSync(path.join(outside, "outside-recipe.mjs"), path.join(exportRoot, "linked-recipe.mjs"));

  const linkedRecipe = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "linked-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(linkedRecipe.status, 1, linkedRecipe.output);
  assert.match(linkedRecipe.stdout, /"code":"ROOT_ESCAPE"/u);

  return { outside };
};

const checkSymlinkedOutputParent = ({ run, exporterCli, exportRoot, outside }) => {
  for (const [name, source, animatedOutput] of [
    ["linked-source", "linked-source.svg", "assets/linked-source.gif"],
    ["linked-output", "logo.svg", "linked-output/escaped.gif"],
  ]) {
    writeFileSync(
      path.join(exportRoot, `${name}-recipe.mjs`),
      readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
        .replace('source: "logo.svg"', `source: "${source}"`)
        .replace('staticOutput: "assets/logo-static.png"', `staticOutput: "assets/${name}.png"`)
        .replace(
          'animatedOutput: "assets/logo-animated.gif"',
          `animatedOutput: "${animatedOutput}"`,
        ),
    );

    const result = run(process.execPath, [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      `${name}-recipe.mjs`,
      "--check",
      "--json",
    ]);

    assert.equal(result.status, 1, result.output);
    assert.match(result.stdout, /"code":"ROOT_ESCAPE"/u);
  }

  assert.equal(existsSync(path.join(outside, "escaped.gif")), false);
};

const rejectsSymlinkedInputAndOutputParentEscapes = ({ run, exporterCli, temp, exportRoot }) => {
  const { outside } = checkSymlinkedSource({ run, exporterCli, temp, exportRoot });
  checkSymlinkedOutputParent({ run, exporterCli, exportRoot, outside });
};

export const checkPathBoundary = (context) => {
  context.check("README logo exporter rejects GIF timing that disagrees with recipe fps", () =>
    rejectsGifTimingThatDisagreesWithRecipeFps(context),
  );
  context.check("README logo exporter redacts an invalid absolute recipe argument", () =>
    redactsAnInvalidAbsoluteRecipeArgument(context),
  );
  context.check("README logo exporter rejects root escape", () => rejectsRootEscape(context));
  context.check("README logo exporter rejects symlinked input and output-parent escapes", () =>
    rejectsSymlinkedInputAndOutputParentEscapes(context),
  );
};
