import { ok } from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  displayArtifact,
  displayCommand,
  runDrawio,
  withCommandOutput,
} from "./render-command.mjs";
import { verifyRenderDirectoryBinding } from "./render-directory-binding.mjs";
import {
  commitRenderArtifacts,
  removeRenderStagingDirectory,
  verifyCommittedRenderArtifacts,
} from "./transactional-render-output.mjs";
import { validatePng } from "./render-png.mjs";
import { validateSvg } from "./render-svg.mjs";

const renderStagedArtifacts = ({
  drawio,
  pageArgs,
  childInput,
  childStagedPng,
  childStagedSvg,
  stagedPng,
  stagedSvg,
  inheritedDirectories,
  verifyBindings,
}) => {
  const render = ({ format, options, output, staged, validate }) => {
    const result = runDrawio(
      drawio,
      ["-x", "-f", format, ...options, "-b", "10", ...pageArgs, "-o", output, childInput],
      inheritedDirectories,
    );

    verifyBindings();

    let identity;

    try {
      identity = validate(staged);
    } catch (error) {
      throw withCommandOutput(error, result);
    }

    verifyBindings();

    return identity;
  };

  const pngIdentity = render({
    format: "png",
    options: ["-s", "2"],
    output: childStagedPng,
    staged: stagedPng,
    validate: validatePng,
  });

  const svgIdentity = render({
    format: "svg",
    options: ["--svg-theme", "dark", "-e"],
    output: childStagedSvg,
    staged: stagedSvg,
    validate: validateSvg,
  });

  return { pngIdentity, svgIdentity };
};

const finalizeRender = (
  commitResult,
  { stagingBinding, parentBinding, stagedPngName, stagedSvgName, committedArtifacts, onCleanup },
) => {
  if (!commitResult.preserveStagingDirectory) {
    onCleanup();
    removeRenderStagingDirectory(stagingBinding, parentBinding, [stagedPngName, stagedSvgName]);
    // Unlinking the private hard links is itself an adversarial boundary. The
    // public artifacts receive the definitive digest pass only afterwards.
    verifyCommittedRenderArtifacts(committedArtifacts);
  }
};

const prepareRenderInputs = ({
  inputPath,
  stagedPngName,
  stagedSvgName,
  parentBinding,
  stagingBinding,
  verifyBindings,
}) => {
  const anchoredInput = path.join(parentBinding.descriptorPath, path.basename(inputPath));
  const stagedPng = path.join(stagingBinding.descriptorPath, stagedPngName);
  const stagedSvg = path.join(stagingBinding.descriptorPath, stagedSvgName);
  const childParent = "/proc/self/fd/3";
  const childStaging = "/proc/self/fd/4";
  const childInput = path.join(childParent, path.basename(inputPath));
  const childStagedPng = path.join(childStaging, stagedPngName);
  const childStagedSvg = path.join(childStaging, stagedSvgName);
  const inheritedDirectories = [parentBinding.handle, stagingBinding.handle];

  verifyBindings();
  ok(
    fs.lstatSync(anchoredInput).isFile(),
    "draw.io input is not a regular descriptor-anchored file",
  );

  verifyBindings();

  return {
    childInput,
    childStagedPng,
    childStagedSvg,
    stagedPng,
    stagedSvg,
    inheritedDirectories,
  };
};

export const renderAndCommit = ({
  drawio,
  pageArgs,
  inputPath,
  lightPng,
  darkSvg,
  stagedPngName,
  stagedSvgName,
  parentBinding,
  stagingBinding,
  onCleanup,
}) => {
  const verifyBindings = () => {
    verifyRenderDirectoryBinding(parentBinding, { description: "render output parent" });
    verifyRenderDirectoryBinding(stagingBinding, { description: "render staging directory" });
  };

  const inputs = prepareRenderInputs({
    inputPath,
    stagedPngName,
    stagedSvgName,
    parentBinding,
    stagingBinding,
    verifyBindings,
  });

  const { pngIdentity, svgIdentity } = renderStagedArtifacts({
    drawio,
    pageArgs,
    verifyBindings,
    ...inputs,
  });

  const anchoredLightPng = path.join(parentBinding.descriptorPath, path.basename(lightPng));
  const anchoredDarkSvg = path.join(parentBinding.descriptorPath, path.basename(darkSvg));
  const { stagedPng, stagedSvg } = inputs;

  const committedArtifacts = [
    { staged: stagedPng, destination: anchoredLightPng, expectedIdentity: pngIdentity },
    { staged: stagedSvg, destination: anchoredDarkSvg, expectedIdentity: svgIdentity },
  ];

  const commitResult = commitRenderArtifacts(committedArtifacts, stagingBinding.descriptorPath, {
    expectedStagingIdentity: stagingBinding,
  });

  finalizeRender(commitResult, {
    stagingBinding,
    parentBinding,
    stagedPngName,
    stagedSvgName,
    committedArtifacts,
    onCleanup,
  });

  return commitResult;
};

export const renderOutputPaths = (inputPath, args) => {
  const lightPng = `${inputPath}.png`;
  const darkSvg = `${inputPath.replace(/\.drawio$/iu, "")}.dark.svg`;
  const pageArgs = args.pageIndex ? ["--page-index", String(args.pageIndex)] : [];
  const stagedPngName = path.basename(lightPng);
  const stagedSvgName = path.basename(darkSvg);

  return { lightPng, darkSvg, pageArgs, stagedPngName, stagedSvgName };
};

export const printRenderOutputs = ({ drawio, lightPng, darkSvg }, commitResult, stagingBinding) => {
  console.log(`draw.io CLI: ${displayCommand(drawio)}`);
  console.log(`light PNG: ${displayArtifact(lightPng)}`);
  console.log(`dark SVG: ${displayArtifact(darkSvg)}`);

  if (commitResult.recoveryDirectory) {
    console.log(`replacement recovery directory: ${stagingBinding.lexicalPath}`);
  }
};
