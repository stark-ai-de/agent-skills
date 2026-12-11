import { closeSync, rmSync } from "node:fs";
import nodePath from "node:path";
import { removeAnchoredStageDirectory, TransactionalOutputError } from "./transactional-output.mjs";

const cleanupStage = function cleanupStage(stage, outputPath, label, cleanupErrors) {
  if (!stage) {
    return;
  }

  try {
    removeAnchoredStageDirectory(stage, [nodePath.basename(outputPath)]);
  } catch {
    cleanupErrors.push(label);
  }
};

const closeHandles = function closeHandles(handles, cleanupErrors) {
  for (const handle of handles) {
    if (!handle) {
      continue;
    }

    try {
      closeSync(handle.descriptor);
    } catch {
      cleanupErrors.push("directory descriptor");
    }
  }
};

export const cleanupExport = function cleanupExport({
  runDirectory,
  config,
  preserveStageDirectories,
  staticStage,
  animatedStage,
  staticOutputParent,
  animatedOutputParent,
}) {
  const cleanupErrors = [];

  try {
    rmSync(runDirectory, { recursive: true, force: true });
  } catch {
    cleanupErrors.push("run directory");
  }

  if (!preserveStageDirectories) {
    cleanupStage(staticStage, config.staticOutputPath, "static stage directory", cleanupErrors);
    cleanupStage(
      animatedStage,
      config.animatedOutputPath,
      "animated stage directory",
      cleanupErrors,
    );
  }

  closeHandles(
    [staticStage, animatedStage, staticOutputParent, animatedOutputParent],
    cleanupErrors,
  );

  return cleanupErrors;
};

export const reportCleanupFailure = function reportCleanupFailure(primaryError, cleanupErrors) {
  if (primaryError) {
    throw primaryError;
  }

  if (cleanupErrors.length > 0) {
    throw new TransactionalOutputError(
      "OUTPUT_CLEANUP_INCOMPLETE",
      "generated outputs are valid, but one or more temporary directories could not be removed",
    );
  }
};
