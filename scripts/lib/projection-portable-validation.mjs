import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { pluginArtifactPaths } from "./release-plugin-artifacts.mjs";
import { fromPosix, lstatOrNull } from "./projection-paths.mjs";
import { compareTrees } from "./projection-tree-comparison.mjs";
import { portableContentErrors } from "./projection-portable-checks.mjs";
import { writePortableStage } from "./projection-package-stages.mjs";

export const validatePortableProjection = function validatePortableProjection({
  root = process.cwd(),
  target = pluginArtifactPaths().portableTarget,
  gitRoot = root,
} = {}) {
  const resolvedRoot = path.resolve(root);
  const bundle = loadValidatedBundle(resolvedRoot);
  const targetRoot = path.join(resolvedRoot, fromPosix(target));
  const errors = [];
  const targetStat = lstatOrNull(targetRoot);

  if (!targetStat?.isDirectory()) {
    return { bundle, errors: [`portable projection is missing or not a directory: ${target}`] };
  }

  errors.push(...portableContentErrors(resolvedRoot, targetRoot, bundle));

  const expectedStage = fs.mkdtempSync(path.join(os.tmpdir(), "portable-validate-"));
  let drift;

  try {
    writePortableStage(resolvedRoot, expectedStage, bundle, { gitRoot });
    const expectedManifest = fs.readFileSync(path.join(expectedStage, "SOURCE-MANIFEST.json"));
    const actualManifest = fs.readFileSync(path.join(targetRoot, "SOURCE-MANIFEST.json"));

    if (Buffer.compare(expectedManifest, actualManifest) !== 0) {
      errors.push("SOURCE-MANIFEST.json does not match the validated canonical projection");
    }

    drift = compareTrees(expectedStage, targetRoot);
  } finally {
    fs.rmSync(expectedStage, { recursive: true, force: true });
  }

  errors.push(...drift.map((item) => `portable projection drift: ${item}`));

  return { bundle, errors: [...new Set(errors)] };
};
