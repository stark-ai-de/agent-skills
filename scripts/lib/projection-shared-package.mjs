import path from "node:path";
import { canonicalJson } from "./canonical-json.mjs";
import { assertNoUntrackedReleaseInputs } from "./git-index.mjs";
import {
  copyPackageAssets,
  copyPackageLicense,
  writeGeneratedFile,
} from "./projection-file-writes.mjs";
import { buildSourceManifest, generatedReadme } from "./projection-manifests.mjs";
import { writeSkillProjection } from "./projection-package-stages.mjs";

const filesToWrite = (files = []) => files;

export const writeSharedPackageFiles = function writeSharedPackageFiles({
  root,
  stage,
  bundle,
  kind,
  manifestFiles,
  includePluginManifest,
  pluginManifest,
  includeAssets,
  assetFiles,
  extraFiles,
  provenance,
  readmeContent,
  gitRoot = root,
}) {
  assertNoUntrackedReleaseInputs(
    gitRoot,
    bundle.skills.map((entry) => entry.source),
  );

  if (includePluginManifest) {
    writeGeneratedFile(
      path.join(stage, ".codex-plugin", "plugin.json"),
      canonicalJson(pluginManifest),
      manifestFiles,
      ".codex-plugin/plugin.json",
    );
  }

  for (const entry of bundle.skills) {
    writeSkillProjection({ root, stage, entry, manifestFiles, gitRoot });
  }

  copyPackageLicense({ root, stage, manifestFiles, gitRoot });
  writeGeneratedFile(
    path.join(stage, "README.md"),
    readmeContent ?? generatedReadme({ kind, bundle, root }),
    manifestFiles,
    "README.md",
  );

  if (includeAssets) {
    copyPackageAssets(assetFiles === undefined ? [] : assetFiles, {
      root,
      stage,
      manifestFiles,
      gitRoot,
    });
  }

  for (const file of filesToWrite(extraFiles)) {
    writeGeneratedFile(path.join(stage, file.path), file.content, manifestFiles, file.path);
  }

  writeGeneratedFile(
    path.join(stage, "SOURCE-MANIFEST.json"),
    canonicalJson({ ...buildSourceManifest({ root, bundle, kind, manifestFiles }), ...provenance }),
    manifestFiles,
    "SOURCE-MANIFEST.json",
  );
};
