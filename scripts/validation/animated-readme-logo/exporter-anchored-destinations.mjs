import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const prepareOutputParentSwap = ({ temp, exportRoot, exportAssets }) => {
  writeFileSync(
    path.join(exportRoot, "parent-race-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8")
      .replace('staticOutput: "assets/logo-static.png"', 'staticOutput: "assets/parent-race.png"')
      .replace(
        'animatedOutput: "assets/logo-animated.gif"',
        'animatedOutput: "assets/parent-race.gif"',
      ),
  );
  const staticOutput = path.join(exportAssets, "parent-race.png");
  const animatedOutput = path.join(exportAssets, "parent-race.gif");
  writeFileSync(staticOutput, "prior-static-output");
  writeFileSync(animatedOutput, "prior-animated-output");
  const movedAssets = path.join(exportRoot, "assets-before-parent-swap");
  const foreignAssets = path.join(temp, "foreign-parent-swap-target");
  mkdirSync(foreignAssets);
  writeFileSync(path.join(foreignAssets, "parent-race.png"), "foreign-static-output");
  writeFileSync(path.join(foreignAssets, "parent-race.gif"), "foreign-animated-output");

  return { movedAssets, foreignAssets };
};

const runWithSwappedOutputParent = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
  movedAssets,
  foreignAssets,
}) => {
  const result = run(
    process.execPath,
    [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      "parent-race-recipe.mjs",
      "--replace",
      "--json",
    ],
    {
      cwd: temp,
      env: {
        ...exporterEnvironment,
        LOGO_EXPORT_SWAP_PARENT: exportAssets,
        LOGO_EXPORT_SWAP_PARENT_BACKUP: movedAssets,
        LOGO_EXPORT_SWAP_PARENT_FOREIGN: foreignAssets,
      },
    },
  );

  assert.equal(result.status, 2, result.output);
  assert.match(result.stdout, /"code":"OUTPUT_ROLLBACK_INCOMPLETE"/u);
  assert.equal(
    readFileSync(path.join(foreignAssets, "parent-race.png"), "utf-8"),
    "foreign-static-output",
  );
  assert.equal(
    readFileSync(path.join(foreignAssets, "parent-race.gif"), "utf-8"),
    "foreign-animated-output",
  );
  assert.equal(
    readdirSync(foreignAssets).some((entry) => entry.startsWith(".readme-logo-")),
    false,
  );
};

const verifyPreservedOutputParents = ({ exportAssets, movedAssets, foreignAssets }) => {
  const retainedStages = readdirSync(movedAssets).filter((entry) =>
    entry.startsWith(".readme-logo-"),
  );

  assert.equal(retainedStages.length, 2);

  for (const entry of retainedStages) {
    rmSync(path.join(movedAssets, entry), { recursive: true, force: true });
  }

  rmSync(exportAssets, { force: true });
  renameSync(movedAssets, exportAssets);
  rmSync(foreignAssets, { recursive: true, force: true });
};

const rejectsAnOutputParentSwapWithoutTouchingTheNewTarget = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  const { movedAssets, foreignAssets } = prepareOutputParentSwap({
    temp,
    exportRoot,
    exportAssets,
  });

  runWithSwappedOutputParent({
    run,
    exporterCli,
    temp,
    exportRoot,
    exportAssets,
    exporterEnvironment,
    movedAssets,
    foreignAssets,
  });
  verifyPreservedOutputParents({
    exportAssets,
    movedAssets,
    foreignAssets,
  });
};

export const checkAnchoredDestinations = (context) => {
  context.check(
    "README logo exporter rejects an output-parent swap without touching the new target",
    () => rejectsAnOutputParentSwapWithoutTouchingTheNewTarget(context),
  );
};
