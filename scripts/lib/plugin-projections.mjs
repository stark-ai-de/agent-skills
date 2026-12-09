import path from "node:path";
import process from "node:process";

import { loadValidatedBundle } from "./bundle-contract.mjs";
import { pluginArtifactPaths } from "./release-plugin-artifacts.mjs";

import { fromPosix } from "./projection-paths.mjs";

import { finishStagedProjection, withStage } from "./projection-staging.mjs";

import { writePortableStage } from "./projection-package-stages.mjs";

const artifactPaths = pluginArtifactPaths();
export const PORTABLE_TARGET = artifactPaths.portableTarget;
export const RETIRED_OPENAI_ADAPTER_TARGET = artifactPaths.retiredOpenAiAdapter;

const resolveRoot = function resolveRoot(root = process.cwd()) {
  return path.resolve(root);
};

export const syncGeneratedProjection = function syncGeneratedProjection({
  root = process.cwd(),
  target,
  check = false,
  writer,
} = {}) {
  const resolvedRoot = resolveRoot(root);
  const bundle = loadValidatedBundle(resolvedRoot);

  const staged = withStage(resolvedRoot, target, (stage) =>
    writer({ root: resolvedRoot, stage, bundle }),
  );

  const drift = finishStagedProjection({ ...staged, check });

  return {
    bundle,
    drift,
    target: path.join(resolvedRoot, fromPosix(target)),
  };
};

export const stagePortableProjection = function stagePortableProjection(
  root = process.cwd(),
  target = PORTABLE_TARGET,
  { gitRoot, dependencyRoot } = {},
) {
  const resolvedRoot = resolveRoot(root);
  const bundle = loadValidatedBundle(resolvedRoot);

  return withStage(resolvedRoot, target, (stage) =>
    writePortableStage(resolvedRoot, stage, bundle, {
      gitRoot: gitRoot ?? resolvedRoot,
      dependencyRoot: dependencyRoot ?? resolvedRoot,
    }),
  );
};

export const syncPortableProjection = function syncPortableProjection({
  root = process.cwd(),
  target = PORTABLE_TARGET,
  check = false,
  gitRoot,
  dependencyRoot,
} = {}) {
  const resolvedRoot = resolveRoot(root);
  const bundle = loadValidatedBundle(resolvedRoot);

  const staged = withStage(resolvedRoot, target, (stage) =>
    writePortableStage(resolvedRoot, stage, bundle, {
      gitRoot: gitRoot ?? resolvedRoot,
      dependencyRoot: dependencyRoot ?? resolvedRoot,
    }),
  );

  const drift = finishStagedProjection({ ...staged, check });

  return { bundle, drift, target: path.join(resolvedRoot, fromPosix(target)) };
};
