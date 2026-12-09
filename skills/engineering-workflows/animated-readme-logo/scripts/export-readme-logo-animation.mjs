#!/usr/bin/env node

import {
  outputSuccess,
  outputFailure,
  isNodeIoError,
  normalizeExportError,
} from "./lib/export-cli-output.mjs";

import { performExport, captureExportFailure } from "./lib/export-transaction.mjs";

import { cleanupExport, reportCleanupFailure } from "./lib/export-cleanup.mjs";

import { inspectRenderTools } from "./lib/export-render-tools.mjs";

import { checkRecipe } from "./lib/export-frames.mjs";

import { assertCanonicalSource, MAX_SOURCE_BYTES } from "./lib/export-svg-input.mjs";

import { readUtf8FileBounded } from "./lib/export-bounded-read.mjs";

import { canonicalDirectory, existingRegularFile, safeRelativePath } from "./lib/export-paths.mjs";
import { safeOutputPath } from "./lib/export-output-path.mjs";

import { existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { pathToFileURL } from "node:url";

import { parseArgs, usage } from "./lib/export-cli.mjs";
import { fail } from "./lib/export-errors.mjs";
import {
  assertRecipeKeys,
  readFrameGeometry,
  readExportLimits,
} from "./lib/export-recipe-limits.mjs";

const recipeObject = function recipeObject(value) {
  if (Object(value) !== value || Array.isArray(value)) {
    fail("INVALID_RECIPE", "recipe default export must be an object");
  }

  return value;
};

const validateRecipe = function validateRecipe(recipeValue, root, recipePath) {
  const recipe = recipeObject(recipeValue);
  assertRecipeKeys(recipe);

  if (recipe.schemaVersion !== 1) {
    fail("INVALID_RECIPE", "recipe schemaVersion must be exactly 1");
  }

  const sourcePath = existingRegularFile(root, recipe.source, "recipe source", ".svg");
  const staticOutputPath = safeOutputPath(root, recipe.staticOutput, "static output", ".png");
  const animatedOutputPath = safeOutputPath(root, recipe.animatedOutput, "animated output", ".gif");
  const paths = [sourcePath, recipePath, staticOutputPath, animatedOutputPath];

  if (new Set(paths).size !== paths.length) {
    fail("PATH_COLLISION", "recipe source, recipe module, and outputs must use distinct paths");
  }

  const geometry = readFrameGeometry(recipe);
  const limits = readExportLimits(recipe);

  let renderFrame;

  try {
    renderFrame = Function.prototype.bind.call(recipe.renderFrame, recipe);
  } catch {
    fail("INVALID_RECIPE", "recipe must export a renderFrame function");
  }

  return {
    source: recipe.source,
    sourcePath,
    staticOutput: recipe.staticOutput,
    staticOutputPath,
    animatedOutput: recipe.animatedOutput,
    animatedOutputPath,
    ...geometry,
    ...limits,
    renderFrame,
  };
};

const loadConfiguration = async function loadConfiguration(root, recipeArgument) {
  safeRelativePath(recipeArgument, "recipe", ".mjs");
  const recipePath = existingRegularFile(root, recipeArgument, "recipe", ".mjs");
  let version;

  try {
    version = statSync(recipePath).mtimeMs;
  } catch {
    fail("RECIPE_LOAD_FAILED", "recipe module could not be inspected", "io");
  }

  let module;

  try {
    module = await import(`${pathToFileURL(recipePath).href}?v=${version}`);
  } catch (error) {
    fail(
      "RECIPE_LOAD_FAILED",
      "recipe module could not be loaded",
      isNodeIoError(error) ? "io" : undefined,
    );
  }

  return validateRecipe(module.default, root, recipePath);
};

const exportArtifacts = async function exportArtifacts(root, config, verifiedFrames, replace) {
  if (!replace && (existsSync(config.staticOutputPath) || existsSync(config.animatedOutputPath))) {
    fail(
      "OUTPUT_EXISTS",
      "one or more declared outputs already exist; rerun with --replace only after reviewing the recipe and destinations",
    );
  }

  const { rsvgVersion, ffmpegVersion } = inspectRenderTools(root);
  const runDirectory = mkdtempSync(nodePath.join(tmpdir(), "animated-readme-logo-export-"));
  const stages = {};
  let preserveStageDirectories = false;
  let result;
  let primaryError;

  try {
    const commitResult = performExport({
      root,
      config,
      verifiedFrames,
      replace,
      runDirectory,
      stages,
    });

    preserveStageDirectories ||= Boolean(commitResult?.preserveStageDirectories);
    result = {
      rsvgVersion,
      ffmpegVersion,
      recoveryRetained: Boolean(commitResult?.retainedRecovery),
    };
  } catch (error) {
    ({ primaryError, preserveStageDirectories } = captureExportFailure(error, {
      root,
      config,
      stages,
      preserveStageDirectories,
    }));
  }

  const cleanupErrors = cleanupExport({
    runDirectory,
    config,
    preserveStageDirectories,
    ...stages,
  });

  reportCleanupFailure(primaryError, cleanupErrors);

  return result;
};

const execute = async function execute(args) {
  if (!args.root || !args.recipe) {
    fail("MISSING_ARGUMENT", "--root and --recipe are required", "usage");
  }

  const root = canonicalDirectory(args.root, "--root");
  const config = await loadConfiguration(root, args.recipe);

  const sourceSvg = readUtf8FileBounded(
    config.sourcePath,
    MAX_SOURCE_BYTES,
    "canonical SVG",
    "INVALID_SOURCE",
  );

  assertCanonicalSource(sourceSvg);
  const verifiedFrames = await checkRecipe(config, sourceSvg);

  const tools = args.check
    ? null
    : await exportArtifacts(root, config, verifiedFrames, args.replace);

  outputSuccess(args, config, tools);
};

const main = async function main() {
  let args;

  try {
    args = parseArgs(process.argv.slice(2));

    if (args.help) {
      console.log(usage());

      return;
    }

    await execute(args);
  } catch (error) {
    const normalized = normalizeExportError(error);

    outputFailure(args, normalized);

    if (!args?.json && normalized.category === "usage") {
      console.error(usage());
    }

    process.exitCode = ["usage", "io"].includes(normalized.category) ? 2 : 1;
  }
};

await main();
