import assert from "node:assert/strict";
import { readFileSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import path from "node:path";

const validatesGifPaletteSizeWithTransparency = ({ run, exporterCli, exportRoot }) => {
  const baseRecipe = readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8");

  for (const { name, colors, transparency, status } of [
    { name: "two-transparent", colors: 2, transparency: true, status: 1 },
    { name: "two-opaque", colors: 2, transparency: false, status: 0 },
    { name: "three-transparent", colors: 3, transparency: true, status: 0 },
  ]) {
    writeFileSync(
      path.join(exportRoot, `${name}-recipe.mjs`),
      baseRecipe
        .replace(
          "preserveTransparency: true,",
          `gifMaxColors: ${colors},\n  preserveTransparency: ${transparency},`,
        )
        .replace('staticOutput: "assets/logo-static.png"', `staticOutput: "assets/${name}.png"`)
        .replace(
          'animatedOutput: "assets/logo-animated.gif"',
          `animatedOutput: "assets/${name}.gif"`,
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

    assert.equal(result.status, status, result.output);

    if (status === 1) {
      assert.match(result.stdout, /"code":"INVALID_RECIPE"/u);
    }
  }
};

const requiresOutputAncestorsToBeDirectories = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(path.join(exportRoot, "blocked"), "regular file");
  writeFileSync(
    path.join(exportRoot, "blocked-output-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'staticOutput: "assets/logo-static.png"',
      'staticOutput: "blocked/logo.png"',
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "blocked-output-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"INVALID_OUTPUT"/u);
};

const rejectsDanglingOutputAncestorSymlinks = ({ run, exporterCli, exportRoot, exportAssets }) => {
  symlinkSync("missing-output-target", path.join(exportRoot, "dangling-output"));
  writeFileSync(
    path.join(exportRoot, "dangling-output-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'staticOutput: "assets/logo-static.png"',
      'staticOutput: "dangling-output/logo.png"',
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "dangling-output-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"INVALID_OUTPUT"/u);

  symlinkSync("missing-exact-output.png", path.join(exportAssets, "dangling-exact.png"));
  writeFileSync(
    path.join(exportRoot, "dangling-exact-output-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'staticOutput: "assets/logo-static.png"',
      'staticOutput: "assets/dangling-exact.png"',
    ),
  );

  const exactResult = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "dangling-exact-output-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(exactResult.status, 2, exactResult.output);
  assert.match(exactResult.stdout, /"code":"INVALID_OUTPUT"/u);
};

const rejectsOversizedCanonicalSvgBeforeLoadingIt = ({ run, exporterCli, exportRoot }) => {
  const oversizedSource = path.join(exportRoot, "oversized.svg");
  writeFileSync(oversizedSource, "");
  truncateSync(oversizedSource, 8 * 1024 * 1024 + 1);
  writeFileSync(
    path.join(exportRoot, "oversized-source-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'source: "logo.svg"',
      'source: "oversized.svg"',
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "oversized-source-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_SOURCE"/u);
};

const rejectsInvalidCanonicalSvgUtf8 = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(
    path.join(exportRoot, "invalid-utf8.svg"),
    Buffer.concat([
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1">'),
      Buffer.from([0xff]),
      Buffer.from("</svg>"),
    ]),
  );
  writeFileSync(
    path.join(exportRoot, "invalid-utf8-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'source: "logo.svg"',
      'source: "invalid-utf8.svg"',
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "invalid-utf8-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_SOURCE"/u);
};

export const checkInputValidation = (context) => {
  context.check("README logo exporter validates GIF palette size with transparency", () =>
    validatesGifPaletteSizeWithTransparency(context),
  );
  context.check("README logo exporter requires output ancestors to be directories", () =>
    requiresOutputAncestorsToBeDirectories(context),
  );
  context.check("README logo exporter rejects dangling output-ancestor symlinks", () =>
    rejectsDanglingOutputAncestorSymlinks(context),
  );
  context.check("README logo exporter rejects oversized canonical SVG before loading it", () =>
    rejectsOversizedCanonicalSvgBeforeLoadingIt(context),
  );
  context.check("README logo exporter rejects invalid canonical SVG UTF-8", () =>
    rejectsInvalidCanonicalSvgUtf8(context),
  );
};
