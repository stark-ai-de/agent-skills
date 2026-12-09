#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { isWindowsPath } from "./lib/drawio-command-paths.mjs";
import { resolveCommandPath } from "./lib/resolve-command-path.mjs";
import { safeDiagnostic, truncateDiagnostic } from "./lib/render-command-diagnostics.mjs";

import {
  commitRenderArtifacts,
  removeRenderStagingDirectory,
  verifyCommittedRenderArtifacts,
} from "./lib/transactional-render-output.mjs";

import {
  createRenderStagingDirectory,
  openRenderDirectoryBinding,
  verifyRenderDirectoryBinding,
} from "./lib/render-directory-binding.mjs";

import { parseRenderArgs, renderUsage } from "./lib/render-cli-arguments.mjs";
import { inspectExecutablePrefix } from "./lib/render-executable-prefix.mjs";
import {
  displayArtifact,
  displayCommand,
  runDrawio,
  withCommandOutput,
} from "./lib/render-command.mjs";
import {
  candidateAvailable,
  classifyWindowsCandidate,
  hasExecutePermission,
} from "./lib/render-executable-permissions.mjs";
import { discoverCandidates } from "./lib/render-discovery.mjs";
import { reportUnavailableRenderer } from "./lib/render-discovery-diagnostics.mjs";
import { validatePng } from "./lib/render-png.mjs";
import { validateSvg } from "./lib/render-svg.mjs";

const classifyExecutable = function classifyExecutable(
  input,
  { pathValue = process.env.PATH || "", maxDepth = 12, platform = process.platform, pathext } = {},
) {
  const original = String(input || "");
  const resolvedInput = resolveCommandPath(original, { pathValue, platform, pathext });
  const chain = [];
  const diagnostics = [];
  const visited = new Set();

  let current = resolvedInput || (/[\\/]/u.test(original) ? original : null);

  let terminalPath = null;
  let source = "unknown";
  let executable = false;
  let stale = false;
  let wrapper = false;
  const wrapperReasons = new Set();
  let wrapperTarget = null;
  let fileKind = "unknown";
  let shebang = null;

  if (isWindowsPath(original)) {
    return classifyWindowsCandidate(original, platform);
  }

  if (!current) {
    return {
      input: original,
      command: original,
      resolvedPath: null,
      terminalPath: null,
      chain,
      source,
      executable,
      stale: true,
      wrapper,
      windows: false,
      wrapperReasons: [...wrapperReasons],
      wrapperTarget,
      fileKind,
      shebang,
      diagnostics: [`not found on PATH: ${truncateDiagnostic(original)}`],
    };
  }

  source = original === resolvedInput ? "path" : "path-command";

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const lexical = path.resolve(current);

    if (visited.has(lexical)) {
      diagnostics.push("executable symlink chain contains a cycle");
      wrapper = true;
      wrapperReasons.add("symlink cycle");
      break;
    }

    visited.add(lexical);
    let stat;

    try {
      stat = fs.lstatSync(lexical);
    } catch {
      stale = true;
      diagnostics.push(`missing executable: ${truncateDiagnostic(lexical)}`);
      break;
    }

    const item = { path: lexical, symlink: stat.isSymbolicLink() };

    if (stat.isSymbolicLink()) {
      let target;

      try {
        target = fs.readlinkSync(lexical);
      } catch (error) {
        stale = true;
        diagnostics.push(`cannot read symlink: ${truncateDiagnostic(error.message)}`);
        chain.push(item);
        break;
      }

      item.target = truncateDiagnostic(target);
      chain.push(item);
      current = path.resolve(path.dirname(lexical), target);
      continue;
    }

    chain.push(item);
    terminalPath = lexical;

    if (!stat.isFile()) {
      stale = true;
      diagnostics.push("resolved executable is not a regular file");
      break;
    }

    executable = platform === "win32" || hasExecutePermission(stat.mode);

    const inspection = inspectExecutablePrefix(lexical, chain);
    ({ shebang, fileKind, wrapperTarget } = inspection);

    for (const reason of inspection.wrapperReasons) {
      wrapperReasons.add(reason);
    }

    wrapper = wrapperReasons.size > 0;

    break;
  }

  if (!terminalPath && !stale) {
    stale = true;
    diagnostics.push("executable symlink chain exceeded the inspection limit");
  }

  if (!executable) {
    diagnostics.push("candidate is not executable");
  }

  const resolvedPath = resolvedInput ? path.resolve(resolvedInput) : null;

  const windows = [...wrapperReasons].some((reason) =>
    /Windows|marker|\.exe|mnt|cmd|PowerShell/iu.test(reason),
  );

  return {
    input: original,
    command: original,
    resolvedPath,
    terminalPath,
    chain,
    source,
    executable,
    stale,
    wrapper,
    windows,
    crossBoundary: false,
    wrapperReasons: [...wrapperReasons],
    wrapperTarget,
    fileKind,
    shebang,
    diagnostics,
  };
};

export const supportsDescriptorAnchoredChild = function supportsDescriptorAnchoredChild(drawio) {
  const candidate =
    typeof drawio === "object" && drawio !== null
      ? drawio
      : classifyExecutable(drawio, { maxDepth: 12 });

  return (
    process.platform === "linux" &&
    Boolean(candidate.executable) &&
    !candidate.stale &&
    !candidate.wrapper &&
    !candidate.windows &&
    !isWindowsPath(candidate.terminalPath || candidate.resolvedPath || candidate.input)
  );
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

const renderStagedArtifacts = ({ drawio, pageArgs, childInput, childStagedPng, childStagedSvg, stagedPng, stagedSvg, inheritedDirectories, verifyBindings }) => {
  let pngIdentity;
  let svgIdentity;

  const pngResult = runDrawio(
    drawio,
    ["-x", "-f", "png", "-s", "2", "-b", "10", ...pageArgs, "-o", childStagedPng, childInput],
    inheritedDirectories,
  );

  verifyBindings();

  try {
    pngIdentity = validatePng(stagedPng);
  } catch (error) {
    throw withCommandOutput(error, pngResult);
  }

  verifyBindings();

  const svgResult = runDrawio(
    drawio,
    [
      "-x",
      "-f",
      "svg",
      "--svg-theme",
      "dark",
      "-e",
      "-b",
      "10",
      ...pageArgs,
      "-o",
      childStagedSvg,
      childInput,
    ],
    inheritedDirectories,
  );

  verifyBindings();

  try {
    svgIdentity = validateSvg(stagedSvg);
  } catch (error) {
    throw withCommandOutput(error, svgResult);
  }

  verifyBindings();

  return { pngIdentity, svgIdentity };
};

const main = function main() {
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
  const drawio = drawioCandidate?.command || null;

  if (!drawioCandidate || !supportsDescriptorAnchoredChild(drawioCandidate)) {
    reportUnavailableRenderer(drawioDiscovery, candidateAvailable, supportsDescriptorAnchoredChild);
    process.exit(1);
  }

  const lightPng = `${inputPath}.png`;
  const darkSvg = `${inputPath.replace(/\.drawio$/iu, "")}.dark.svg`;
  const pageArgs = args.pageIndex ? ["--page-index", String(args.pageIndex)] : [];
  const stagedPngName = path.basename(lightPng);
  const stagedSvgName = path.basename(darkSvg);
  let parentBinding;
  let stagingBinding;
  let preserveStagingDirectory = true;
  let cleanupAttempted = false;

  try {
    parentBinding = openRenderDirectoryBinding(path.dirname(inputPath));
    stagingBinding = createRenderStagingDirectory(parentBinding);
    preserveStagingDirectory = false;

    const verifyBindings = () => {
      verifyRenderDirectoryBinding(parentBinding, { description: "render output parent" });
      verifyRenderDirectoryBinding(stagingBinding, { description: "render staging directory" });
    };

    const anchoredInput = path.join(parentBinding.descriptorPath, path.basename(inputPath));
    const anchoredLightPng = path.join(parentBinding.descriptorPath, path.basename(lightPng));
    const anchoredDarkSvg = path.join(parentBinding.descriptorPath, path.basename(darkSvg));
    const stagedPng = path.join(stagingBinding.descriptorPath, stagedPngName);
    const stagedSvg = path.join(stagingBinding.descriptorPath, stagedSvgName);
    const childParent = "/proc/self/fd/3";
    const childStaging = "/proc/self/fd/4";
    const childInput = path.join(childParent, path.basename(inputPath));
    const childStagedPng = path.join(childStaging, stagedPngName);
    const childStagedSvg = path.join(childStaging, stagedSvgName);
    const inheritedDirectories = [parentBinding.handle, stagingBinding.handle];

    verifyBindings();
    const inputStat = fs.lstatSync(anchoredInput);

    if (inputStat.isSymbolicLink() || !inputStat.isFile()) {
      throw new Error("draw.io input is not a regular descriptor-anchored file");
    }

    verifyBindings();

    const { pngIdentity, svgIdentity } = renderStagedArtifacts({
      drawio,
      pageArgs,
      childInput,
      childStagedPng,
      childStagedSvg,
      stagedPng,
      stagedSvg,
      inheritedDirectories,
      verifyBindings,
    });

    const committedArtifacts = [
      { staged: stagedPng, destination: anchoredLightPng, expectedIdentity: pngIdentity },
      { staged: stagedSvg, destination: anchoredDarkSvg, expectedIdentity: svgIdentity },
    ];

    const commitResult = commitRenderArtifacts(committedArtifacts, stagingBinding.descriptorPath, {
      expectedStagingIdentity: stagingBinding,
    });

    ({ preserveStagingDirectory } = commitResult);

    if (!preserveStagingDirectory) {
      cleanupAttempted = true;
      removeRenderStagingDirectory(stagingBinding, parentBinding, [stagedPngName, stagedSvgName]);
      // Unlinking the private hard links is itself an adversarial boundary. The
      // public artifacts receive the definitive digest pass only afterwards.
      verifyCommittedRenderArtifacts(committedArtifacts);
    }

    console.log(`draw.io CLI: ${displayCommand(drawio)}`);
    console.log(`light PNG: ${displayArtifact(lightPng)}`);
    console.log(`dark SVG: ${displayArtifact(darkSvg)}`);

    if (commitResult.recoveryDirectory) {
      console.log(`replacement recovery directory: ${stagingBinding.lexicalPath}`);
    }
  } catch (error) {
    preserveStagingDirectory = !stagingBinding || Boolean(error?.preserveStagingDirectory);
    console.error(error.message);
    process.exitCode = 1;

    if (!preserveStagingDirectory && !cleanupAttempted && parentBinding && stagingBinding) {
      cleanupAttempted = true;

      try {
        removeRenderStagingDirectory(stagingBinding, parentBinding, [stagedPngName, stagedSvgName]);
      } catch (cleanupError) {
        preserveStagingDirectory = true;
        console.error(
          `render staging directory could not be removed safely and was retained: ${safeDiagnostic(cleanupError.message)}`,
        );
      }
    }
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
