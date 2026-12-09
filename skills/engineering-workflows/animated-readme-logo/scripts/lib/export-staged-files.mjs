import { chmodSync, copyFileSync } from "node:fs";
import nodePath from "node:path";
import { frameName } from "./export-render-tools.mjs";
import { renderAnimatedGif } from "./export-ffmpeg.mjs";
import { assertOutputParentStable } from "./export-output-directories.mjs";
import { sanitizeAndValidatePng } from "./static-png.mjs";
import { strictlyInspectStaticPng, validateAnimatedGif } from "./export-image-validation.mjs";
import { nativeRegularFileSnapshot as captureOutputSnapshot } from "./output-snapshot.mjs";

const stagedPaths = function stagedPaths(config, stages) {
  const { staticOutputParent, animatedOutputParent, staticStage, animatedStage } = stages;
  const staticName = nodePath.basename(config.staticOutputPath);
  const animatedName = nodePath.basename(config.animatedOutputPath);

  return {
    stagedStatic: nodePath.join(staticStage.lexicalPath, staticName),
    stagedAnimated: nodePath.join(animatedStage.lexicalPath, animatedName),
    stagedStaticMutationPath: nodePath.join(staticStage.anchorPath, staticName),
    stagedAnimatedMutationPath: nodePath.join(animatedStage.anchorPath, animatedName),
    staticDestinationMutationPath: nodePath.join(staticOutputParent.anchorPath, staticName),
    animatedDestinationMutationPath: nodePath.join(animatedOutputParent.anchorPath, animatedName),
  };
};

export const prepareOutputFiles = function prepareOutputFiles(root, config, runDirectory, stages) {
  const { staticOutputParent, animatedOutputParent } = stages;
  assertOutputParentStable(root, config.staticOutputPath, staticOutputParent);
  assertOutputParentStable(root, config.animatedOutputPath, animatedOutputParent);

  const {
    stagedStatic,
    stagedAnimated,
    stagedStaticMutationPath,
    stagedAnimatedMutationPath,
    staticDestinationMutationPath,
    animatedDestinationMutationPath,
  } = stagedPaths(config, stages);

  const firstFrame = nodePath.join(runDirectory, frameName(0, "png"));

  copyFileSync(firstFrame, stagedStaticMutationPath);
  sanitizeAndValidatePng(
    stagedStaticMutationPath,
    config.width,
    config.height,
    config.preserveTransparency,
  );
  strictlyInspectStaticPng(stagedStaticMutationPath, config.width, config.height);

  const generatedAnimated = renderAnimatedGif(root, config, runDirectory);

  validateAnimatedGif(generatedAnimated, config);
  copyFileSync(generatedAnimated, stagedAnimatedMutationPath);
  chmodSync(stagedStaticMutationPath, 0o644);
  chmodSync(stagedAnimatedMutationPath, 0o644);
  strictlyInspectStaticPng(stagedStaticMutationPath, config.width, config.height);
  validateAnimatedGif(stagedAnimatedMutationPath, config);
  assertOutputParentStable(root, config.staticOutputPath, staticOutputParent);
  assertOutputParentStable(root, config.animatedOutputPath, animatedOutputParent);
  const staticSnapshot = captureOutputSnapshot(stagedStaticMutationPath);
  const animatedSnapshot = captureOutputSnapshot(stagedAnimatedMutationPath);

  return [
    {
      staged: stagedStatic,
      stagedMutationPath: stagedStaticMutationPath,
      destination: config.staticOutputPath,
      destinationMutationPath: staticDestinationMutationPath,
      validatedSnapshot: staticSnapshot,
    },
    {
      staged: stagedAnimated,
      stagedMutationPath: stagedAnimatedMutationPath,
      destination: config.animatedOutputPath,
      destinationMutationPath: animatedDestinationMutationPath,
      validatedSnapshot: animatedSnapshot,
    },
  ];
};
