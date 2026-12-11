import { renderPngFrames } from "./export-render-tools.mjs";
import {
  ensureOutputParent,
  createAnchoredStage,
  assertOutputParentStable,
} from "./export-output-directories.mjs";
import { prepareOutputFiles } from "./export-staged-files.mjs";
import { replaceOutputsAtomically } from "./transactional-output.mjs";

const recheckOutputParents = function recheckOutputParents(root, config, stages) {
  if (stages.staticOutputParent) {
    assertOutputParentStable(root, config.staticOutputPath, stages.staticOutputParent);
  }

  if (stages.animatedOutputParent) {
    assertOutputParentStable(root, config.animatedOutputPath, stages.animatedOutputParent);
  }
};

export const captureExportFailure = function captureExportFailure(error, context) {
  const { root, config, stages } = context;

  let preserveStageDirectories =
    context.preserveStageDirectories || Boolean(error?.preserveStageDirectories);

  let primaryError = error;

  try {
    recheckOutputParents(root, config, stages);
  } catch (parentError) {
    preserveStageDirectories = true;
    primaryError = parentError;
  }

  return { primaryError, preserveStageDirectories };
};

export const performExport = function performExport({
  root,
  config,
  verifiedFrames,
  replace,
  runDirectory,
  stages,
}) {
  renderPngFrames(root, config, verifiedFrames, runDirectory);
  stages.staticOutputParent = ensureOutputParent(root, config.staticOutputPath, "static output");
  stages.animatedOutputParent = ensureOutputParent(
    root,
    config.animatedOutputPath,
    "animated output",
  );
  stages.staticStage = createAnchoredStage(
    stages.staticOutputParent,
    ".readme-logo-static-stage-",
    "static stage directory",
  );
  stages.animatedStage = createAnchoredStage(
    stages.animatedOutputParent,
    ".readme-logo-animated-stage-",
    "animated stage directory",
  );
  const stagedOutputs = prepareOutputFiles(root, config, runDirectory, stages);

  return replaceOutputsAtomically(stagedOutputs, { replace });
};
