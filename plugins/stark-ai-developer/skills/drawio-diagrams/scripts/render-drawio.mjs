#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { isWindowsPath } from "./lib/drawio-command-paths.mjs";
import { safeDiagnostic } from "./lib/render-command-diagnostics.mjs";

import {
  removeRenderStagingDirectory,
} from "./lib/transactional-render-output.mjs";

import {
  createRenderStagingDirectory,
  openRenderDirectoryBinding,
} from "./lib/render-directory-binding.mjs";

import { parseRenderArgs, renderUsage } from "./lib/render-cli-arguments.mjs";
import {
  displayArtifact,
  displayCommand,
} from "./lib/render-command.mjs";
import {
  candidateAvailable,
} from "./lib/render-executable-permissions.mjs";
import { classifyExecutable } from "./lib/render-executable-classification.mjs";
import { discoverCandidates } from "./lib/render-discovery.mjs";
import { reportUnavailableRenderer } from "./lib/render-discovery-diagnostics.mjs";
import { renderAndCommit } from "./lib/render-publication.mjs";

export const supportsDescriptorAnchoredChild = function supportsDescriptorAnchoredChild(drawio) {
  const candidate = drawio !== null && Object(drawio) === drawio
    ? drawio
    : classifyExecutable(drawio, { maxDepth: 12 });

  const { executable, stale, wrapper, windows, terminalPath, resolvedPath, input } = candidate;

  return process.platform === "linux" &&
    Boolean(executable) &&
    ![stale, wrapper, windows].some(Boolean) &&
    !isWindowsPath(terminalPath || resolvedPath || input);
};

export const inspectDrawioExecutable = function inspectDrawioExecutable(input, options = {}) {
  return classifyExecutable(input, options);
};

export const discoverDrawioCandidates = function discoverDrawioCandidates(options) {
  return discoverCandidates(classifyExecutable, options);
};

export const findDrawio = function findDrawio(options = {}) {
  const candidates = discoverDrawioCandidates(options);
  const available = candidates.filter((candidate) => candidateAvailable(candidate));
  const native = available.find((candidate) => supportsDescriptorAnchoredChild(candidate));
  const selected = native || available[0] || null;

  return options.details ? { selected, candidates } : selected?.command || null;
};

const readRenderRequest = () => {
  let args;

  try {
    args = parseRenderArgs(process.argv.slice(2));
  } catch (error) {
    console.error(safeDiagnostic(error.message));
    console.error(renderUsage());
    process.exit(2);
  }

  if (!args.input || args.help) {
    console.log(renderUsage());
    process.exit(args.help ? 0 : 2);
  }

  const inputPath = path.resolve(args.input);

  if (!fs.existsSync(inputPath)) {
    console.error(`Input not found: ${displayArtifact(inputPath)}`);
    process.exit(2);
  }

  const drawioDiscovery = findDrawio({ details: true });
  const drawioCandidate = drawioDiscovery.selected;

  if (!drawioCandidate || !supportsDescriptorAnchoredChild(drawioCandidate)) {
    reportUnavailableRenderer(drawioDiscovery, candidateAvailable, supportsDescriptorAnchoredChild);
    process.exit(1);
  }

  return { args, inputPath, drawio: drawioCandidate.command };
};

const main = function main() {
  const { args, inputPath, drawio } = readRenderRequest();
  const lightPng = `${inputPath}.png`;
  const darkSvg = `${inputPath.replace(/\.drawio$/iu, "")}.dark.svg`;
  const pageArgs = args.pageIndex ? ["--page-index", String(args.pageIndex)] : [];
  const stagedPngName = path.basename(lightPng);
  const stagedSvgName = path.basename(darkSvg);
  let parentBinding;
  let stagingBinding;
  let cleanupAttempted = false;

  const cleanupFailedRender = (error) => {
    if ([error?.preserveStagingDirectory, cleanupAttempted, !parentBinding, !stagingBinding].some(Boolean)) {
      return;
    }

    try {
      removeRenderStagingDirectory(stagingBinding, parentBinding, [stagedPngName, stagedSvgName]);
    } catch (cleanupError) {
      console.error(
        `render staging directory could not be removed safely and was retained: ${safeDiagnostic(cleanupError.message)}`,
      );
    }
  };

  try {
    parentBinding = openRenderDirectoryBinding(path.dirname(inputPath));
    stagingBinding = createRenderStagingDirectory(parentBinding);

    const commitResult = renderAndCommit({
      drawio, pageArgs, inputPath, lightPng, darkSvg, stagedPngName, stagedSvgName,
      parentBinding, stagingBinding,
      onCleanup: () => { cleanupAttempted = true; },
    });

    console.log(`draw.io CLI: ${displayCommand(drawio)}`);
    console.log(`light PNG: ${displayArtifact(lightPng)}`);
    console.log(`dark SVG: ${displayArtifact(darkSvg)}`);

    if (commitResult.recoveryDirectory) {
      console.log(`replacement recovery directory: ${stagingBinding.lexicalPath}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;

    cleanupFailedRender(error);
  } finally {
    if (stagingBinding) {
      fs.closeSync(stagingBinding.handle);
    }

    if (parentBinding) {
      fs.closeSync(parentBinding.handle);
    }
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
