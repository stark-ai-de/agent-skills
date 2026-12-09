import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const createsMissingOutputParentsOneSafeComponentAtATime = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "missing-parent-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace(
        'staticOutput: "assets/logo-static.png"',
        'staticOutput: "created-parent/deep/logo-static.png"',
      )
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "created-parent/deep/logo-animated.gif"',
      ),
  );

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "missing-parent-recipe.mjs", "--json"],
    { cwd: temp, env: exporterEnvironment },
  );

  assert.equal(result.status, 0, result.output);
  assert.equal(JSON.parse(result.stdout).recoveryRetained, false);
  assert.equal(existsSync(path.join(exportRoot, "created-parent/deep/logo-static.png")), true);
  assert.equal(existsSync(path.join(exportRoot, "created-parent/deep/logo-animated.gif")), true);
  rmSync(path.join(exportRoot, "created-parent"), { recursive: true, force: true });
};

const neverFollowsAnAbsentOutputParentRacedToASymlink = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "missing-parent-race-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace(
        'staticOutput: "assets/logo-static.png"',
        'staticOutput: "late-parent/deep/logo-static.png"',
      )
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "late-parent/deep/logo-animated.gif"',
      ),
  );
  const racedParent = path.join(exportRoot, "late-parent");
  const foreignParent = path.join(temp, "foreign-missing-parent-race");
  mkdirSync(foreignParent);

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "missing-parent-race-recipe.mjs", "--json"],
    {
      cwd: temp,
      env: {
        ...exporterEnvironment,
        LOGO_EXPORT_RACE_PARENT: racedParent,
        LOGO_EXPORT_RACE_PARENT_FOREIGN: foreignParent,
      },
    },
  );

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"ROOT_ESCAPE"/u);
  assert.equal(existsSync(path.join(foreignParent, "deep")), false);
  assert.equal(existsSync(path.join(foreignParent, "logo-static.png")), false);
  assert.equal(existsSync(path.join(foreignParent, "logo-animated.gif")), false);
  rmSync(racedParent);
  rmSync(foreignParent, { recursive: true, force: true });
};

const failurePreservesOutputsAndCleansStages = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  const staticOutput = path.join(exportAssets, "logo-static.png");
  const animatedOutput = path.join(exportAssets, "logo-animated.gif");
  const beforeStatic = readFileSync(staticOutput);
  const beforeAnimated = readFileSync(animatedOutput);

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "recipe.mjs", "--replace", "--json"],
    {
      cwd: temp,
      env: { ...exporterEnvironment, LOGO_EXPORT_FAIL_GIF: "1" },
    },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"TOOL_FAILED"/u);
  assert.doesNotMatch(result.stdout, new RegExp(exportRoot.replaceAll("\\", "\\\\"), "u"));
  assert.doesNotMatch(result.stdout, new RegExp(temp.replaceAll("\\", "\\\\"), "u"));
  assert.deepEqual(readFileSync(staticOutput), beforeStatic);
  assert.deepEqual(readFileSync(animatedOutput), beforeAnimated);
  assert.equal(
    readdirSync(exportAssets).some((entry) => entry.startsWith(".readme-logo-")),
    false,
  );
};

const rejectsAStructurallyInvalidStaticPng = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  pngWithoutImageData,
  exporterEnvironment,
}) => {
  writeFileSync(
    path.join(exportRoot, "invalid-png-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace('staticOutput: "assets/logo-static.png"', 'staticOutput: "assets/invalid.png"')
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "assets/invalid.gif"',
      ),
  );

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "invalid-png-recipe.mjs", "--json"],
    {
      cwd: temp,
      env: { ...exporterEnvironment, LOGO_EXPORT_PNG: pngWithoutImageData },
    },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_STATIC_PNG"/u);
  assert.equal(existsSync(path.join(exportAssets, "invalid.png")), false);
  assert.equal(existsSync(path.join(exportAssets, "invalid.gif")), false);
};

export const checkOutputDirectories = (context) => {
  context.check(
    "README logo exporter creates missing output parents one safe component at a time",
    () => createsMissingOutputParentsOneSafeComponentAtATime(context),
  );
  context.check(
    "README logo exporter never follows an absent output parent raced to a symlink",
    () => neverFollowsAnAbsentOutputParentRacedToASymlink(context),
  );
  context.check("README logo exporter failure preserves outputs and cleans stages", () =>
    failurePreservesOutputsAndCleansStages(context),
  );
  context.check("README logo exporter rejects a structurally invalid static PNG", () =>
    rejectsAStructurallyInvalidStaticPng(context),
  );
};
