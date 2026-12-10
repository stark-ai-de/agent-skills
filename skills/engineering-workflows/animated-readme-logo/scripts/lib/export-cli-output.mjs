import { ExportError } from "./export-errors.mjs";
import { TransactionalOutputError } from "./transactional-output.mjs";

const publicConfiguration = function publicConfiguration(config) {
  return {
    schemaVersion: 1,
    source: config.source,
    staticOutput: config.staticOutput,
    animatedOutput: config.animatedOutput,
    width: config.width,
    height: config.height,
    fps: config.fps,
    frameCount: config.frameCount,
    maxTotalFrameBytes: config.maxTotalFrameBytes,
    maxFileBytes: config.maxFileBytes,
    gifMaxColors: config.gifMaxColors,
    preserveTransparency: config.preserveTransparency,
  };
};

export const outputSuccess = function outputSuccess(args, config, tools) {
  const payload = {
    valid: true,
    status: args.check ? "checked" : "completed",
    recipe: args.recipe,
    ...publicConfiguration(config),
    ...(tools && {
      tools: { rsvgVersion: tools.rsvgVersion, ffmpegVersion: tools.ffmpegVersion },
      recoveryRetained: tools.recoveryRetained,
    }),
    errors: [],
  };

  if (args.json) {
    console.log(JSON.stringify(payload));

    return;
  }

  if (args.check) {
    console.log(`VALID README LOGO RECIPE: ${args.recipe}`);
    console.log(
      `Frames: ${config.frameCount}; size: ${config.width}x${config.height}; fps: ${config.fps}`,
    );
    console.log("Exporter-controlled files written: none (--check)");

    return;
  }

  console.log(`Generated ${config.staticOutput}`);
  console.log(`Generated ${config.animatedOutput}`);
  console.log(
    `Frames: ${config.frameCount}; size: ${config.width}x${config.height}; fps: ${config.fps}; loop: infinite`,
  );
  console.log(`Tools: ${tools.rsvgVersion}; ${tools.ffmpegVersion}`);

  if (tools.recoveryRetained) {
    console.log("Replacement recovery stage directories retained for manual cleanup");
  }
};

export const outputFailure = function outputFailure(args, error) {
  const payload = {
    valid: false,
    status: args?.check ? "check-failed" : "export-failed",
    recipe: null,
    errors: [{ code: error.code ?? "UNEXPECTED_ERROR", message: error.message }],
  };

  if (args?.json || process.argv.includes("--json")) {
    console.log(JSON.stringify(payload));

    return;
  }

  console.error(`README LOGO EXPORT FAILED: [${payload.errors[0].code}] ${error.message}`);
};

export const isNodeIoError = function isNodeIoError(error) {
  return (
    error instanceof Error &&
    error.code !== Object(error.code) &&
    error.code === String(error.code) &&
    (/^E[A-Z0-9_]+$/u.test(error.code) || error.code.startsWith("ERR_FS_"))
  );
};

export const normalizeExportError = function normalizeExportError(error) {
  if (error instanceof ExportError) {
    return error;
  }

  if (error instanceof TransactionalOutputError) {
    return new ExportError(error.code, error.message, error.category);
  }

  if (isNodeIoError(error)) {
    return new ExportError("IO_FAILED", "filesystem operation failed", "io");
  }

  return new ExportError("UNEXPECTED_ERROR", "unexpected exporter failure");
};
