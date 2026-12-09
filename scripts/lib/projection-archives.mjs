import fs from "node:fs";
import path from "node:path";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { assertNoUntrackedReleaseInputs, normalizedGitFileMode } from "./git-index.mjs";
import { listTrackedSourceFiles } from "./git-source-files.mjs";
import { normalizedMode } from "./projection-file-metadata.mjs";
import { fromPosix } from "./projection-paths.mjs";
import { enumerateTree, isGeneratedCachePath } from "./projection-tree.mjs";
import { writeZipStoreV1 } from "./reproducible-archive.mjs";

export const STANDALONE_TARGET = "dist/skills";

export const inspectStandaloneOutput = function inspectStandaloneOutput({
  root,
  output,
  outputStat,
  expectedNames,
}) {
  if (!outputStat) {
    return [];
  }

  if (outputStat.isSymbolicLink()) {
    return [`standalone output is a symlink: ${path.relative(root, output)}`];
  }

  if (!outputStat.isDirectory()) {
    return [`standalone output is not a directory: ${path.relative(root, output)}`];
  }

  const errors = [];

  for (const entry of fs.readdirSync(output, { withFileTypes: true })) {
    if (!expectedNames.has(entry.name)) {
      errors.push(`unexpected ${path.relative(root, path.join(output, entry.name))}`);
    } else if (!entry.isFile()) {
      errors.push(`standalone output entry is not a regular file: ${entry.name}`);
    }
  }

  return errors;
};

const createZipArchive = function createZipArchive(files, output) {
  const entries = Object.entries(files).map(([archivePath, value]) => {
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
      return { path: archivePath, data: value, mode: 0o644 };
    }

    return { path: archivePath, data: value.data, mode: value.mode ?? 0o644 };
  });

  return writeZipStoreV1({ entries, output: path.resolve(output) });
};

const standaloneFiles = function standaloneFiles(resolvedRoot, indexRoot, selected) {
  const files = {};
  const sourceRoot = path.join(resolvedRoot, selected.source);
  assertNoUntrackedReleaseInputs(indexRoot, [selected.source]);

  for (const sourceFile of listTrackedSourceFiles(indexRoot, sourceRoot, selected.source)) {
    if (isGeneratedCachePath(sourceFile.relative)) {
      continue;
    }

    files[`${selected.name}/${sourceFile.relative}`] = {
      data: fs.readFileSync(sourceFile.absolute),
      mode: normalizedGitFileMode(indexRoot, sourceFile.gitPath),
    };
  }

  return files;
};

export const createStandaloneArchive = function createStandaloneArchive({
  root = process.cwd(),
  entry,
  output = path.join(STANDALONE_TARGET, `${entry.name}.zip`),
  gitRoot,
} = {}) {
  const resolvedRoot = path.resolve(root);
  const indexRoot = gitRoot ?? resolvedRoot;
  const bundle = loadValidatedBundle(resolvedRoot);
  const selected = bundle.skills.find((skill) => skill.name === entry.name);

  if (!selected) {
    throw new Error(`standalone skill is not in the validated bundle: ${entry.name}`);
  }

  const files = standaloneFiles(resolvedRoot, indexRoot, selected);

  const outputAbsolute = path.isAbsolute(output)
    ? output
    : path.join(resolvedRoot, fromPosix(output));

  return {
    bundle,
    entry: selected,
    ...createZipArchive(files, outputAbsolute),
  };
};

const modeMapFromSourceManifest = function modeMapFromSourceManifest(sourceRoot) {
  const manifestPath = path.join(sourceRoot, "SOURCE-MANIFEST.json");

  if (!fs.existsSync(manifestPath)) {
    return null;
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

  return new Map(
    (manifest.files ?? []).map((file) => [file.path, Number.parseInt(file.mode, 8) || 0o644]),
  );
};

export const createDirectoryArchive = function createDirectoryArchive({
  sourceRoot,
  output,
  archiveRoot = "",
}) {
  const modes = modeMapFromSourceManifest(sourceRoot);
  const files = {};

  for (const sourceFile of enumerateTree(sourceRoot, "", { excludeGeneratedCaches: true })) {
    const archivePath = archiveRoot ? `${archiveRoot}/${sourceFile.relative}` : sourceFile.relative;
    const mode = modes?.get(sourceFile.relative) ?? normalizedMode(sourceFile.stat);
    files[archivePath] = { data: fs.readFileSync(sourceFile.absolute), mode };
  }

  return createZipArchive(files, path.resolve(output));
};
