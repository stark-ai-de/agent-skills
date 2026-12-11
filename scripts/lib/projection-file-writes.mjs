import fs from "node:fs";
import path from "node:path";
import { normalizedGitFileMode } from "./git-index.mjs";
import { listTrackedSourceFiles } from "./git-source-files.mjs";
import {
  assertInside,
  assertSafeNode,
  fromPosix,
  lstatOrNull,
  toPosix,
} from "./projection-paths.mjs";
import { manifestEntry, normalizedMode } from "./projection-file-metadata.mjs";
import { isGeneratedCachePath } from "./projection-tree.mjs";

const ensureDirectory = function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o755 });
  fs.chmodSync(directory, 0o755);
};

export const copyTree = function copyTree(
  sourceRoot,
  targetRoot,
  manifestFiles,
  { gitRoot, gitPrefix, manifestPrefix },
) {
  if (!gitRoot || !gitPrefix) {
    throw new Error("[REP-001] source copies require a git root and tracked prefix");
  }

  for (const entry of listTrackedSourceFiles(gitRoot, sourceRoot, gitPrefix)) {
    if (isGeneratedCachePath(entry.relative)) {
      continue;
    }

    const stat = assertSafeNode(entry.absolute, entry.relative);

    if (!stat.isFile()) {
      throw new Error(`expected regular file: ${entry.gitPath}`);
    }

    const target = path.join(targetRoot, fromPosix(entry.relative));
    ensureDirectory(path.dirname(target));
    const mode = normalizedGitFileMode(gitRoot, entry.gitPath);
    const bytes = fs.readFileSync(entry.absolute);
    fs.writeFileSync(target, bytes, { mode });
    fs.chmodSync(target, mode);
    const outputPath = toPosix(path.join(manifestPrefix, entry.relative));
    manifestFiles.push(manifestEntry({ path: outputPath, bytes, mode }));
  }
};

const copyRegularFile = function copyRegularFile(
  source,
  target,
  manifestFiles,
  { manifestPath, gitRoot, gitRelative },
) {
  const stat = assertSafeNode(source, manifestPath);

  if (!stat.isFile()) {
    throw new Error(`expected regular file: ${manifestPath}`);
  }

  ensureDirectory(path.dirname(target));
  const mode = normalizedMode(stat, { gitRoot, gitRelative });
  const bytes = fs.readFileSync(source);
  fs.writeFileSync(target, bytes, { mode });
  fs.chmodSync(target, mode);
  manifestFiles.push(manifestEntry({ path: manifestPath, bytes, mode }));
};

export const writeGeneratedFile = function writeGeneratedFile(
  target,
  content,
  manifestFiles,
  manifestPath,
) {
  const mode = 0o644;
  ensureDirectory(path.dirname(target));
  const bytes = Buffer.from(content);
  fs.writeFileSync(target, bytes, { mode });
  fs.chmodSync(target, mode);
  manifestFiles.push(manifestEntry({ path: manifestPath, bytes, mode }));
};

const readRootFile = function readRootFile(root, fileName) {
  const source = path.join(root, fileName);
  assertInside(root, source);
  const stat = lstatOrNull(source);

  if (!stat || !stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`required repository file is not a regular file: ${fileName}`);
  }

  return source;
};

export const copyPackageLicense = function copyPackageLicense({
  root,
  stage,
  manifestFiles,
  gitRoot,
}) {
  copyRegularFile(readRootFile(root, "LICENSE"), path.join(stage, "LICENSE"), manifestFiles, {
    manifestPath: "LICENSE",
    gitRoot,
    gitRelative: "LICENSE",
  });
};

export const copyPackageAssets = function copyPackageAssets(
  assets,
  { root, stage, manifestFiles, gitRoot },
) {
  for (const asset of assets) {
    const gitRelative = toPosix(path.relative(root, asset.source));

    copyRegularFile(asset.source, path.join(stage, "assets", asset.name), manifestFiles, {
      manifestPath: `assets/${asset.name}`,
      gitRoot,
      gitRelative,
    });
  }
};
