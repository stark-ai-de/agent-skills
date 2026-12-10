import fs from "node:fs";
import path from "node:path";
import { isReleaseEvidenceString } from "../../lib/release-validation-runs.mjs";
import { filesBelow, sha256 } from "./fixture-tree.mjs";

const checkStoragePolicy = (stdout, { backupId, storageLocator }, fail) => {
  if (!stdout.includes("Backup storage policy: outside-git-worktree")) {
    fail(`output must identify the outside-git-worktree storage policy`);
  }

  if (
    path.isAbsolute(storageLocator) ||
    storageLocator.includes("\\") ||
    storageLocator.split("/").includes("..") ||
    !storageLocator.endsWith(`/${backupId}`) ||
    (!storageLocator.startsWith("user-state/") && !storageLocator.startsWith("external-root/"))
  ) {
    fail(`backup storage locator must be portable, relative, and resolvable`);
  }
};

const readReportedPaths = (result, expectedMode, fail) => {
  if (result.status !== 0) {
    fail(`${expectedMode} backup failed: ${result.stderr.trim() || result.stdout.trim()}`);

    return null;
  }

  const [backupDir, backupId, backupRoot, storageLocator, manifestPath] = [
    /^Backup created at (?<directory>.+)$/mu,
    /^Backup ID: (?<id>.+)$/mu,
    /^Backup storage root: (?<root>.+)$/mu,
    /^Backup storage locator: (?<locator>.+)$/mu,
    /^Manifest: (?<manifest>.+)$/mu,
  ].map((pattern) => result.stdout.match(pattern)?.[1]);

  if (
    ![backupDir, backupId, backupRoot, storageLocator, manifestPath].every(Boolean) ||
    backupId !== path.basename(backupDir) ||
    path.dirname(backupDir) !== backupRoot ||
    manifestPath !== path.join(backupDir, "backup-manifest.json")
  ) {
    fail(`output must report the storage root, atomic backup root, and manifest`);

    return null;
  }

  checkStoragePolicy(result.stdout, { backupId, storageLocator }, fail);

  return { backupDir, backupId, backupRoot, storageLocator, manifestPath };
};

const checkManifestPath = ({ backupDir, manifestPath }, isWithin, fail) => {
  if (
    !fs.existsSync(backupDir) ||
    !fs.statSync(backupDir).isDirectory() ||
    !fs.existsSync(manifestPath) ||
    !isWithin(backupDir, manifestPath)
  ) {
    fail(`reported manifest must be inside the atomically created backup root`);

    return false;
  }

  return true;
};

const readManifest = (manifestPath, fail) => {
  let manifest;

  try {
    const raw = fs.readFileSync(manifestPath, "utf-8");
    manifest = JSON.parse(raw);

    if (raw !== `${JSON.stringify(manifest, null, 2)}\n`) {
      fail(`manifest serialization must be deterministic`);
    }
  } catch (error) {
    fail(`manifest is not valid JSON: ${error.message}`);

    return null;
  }

  return manifest;
};

const checkManifestMetadata = (
  manifest,
  stdout,
  { expectedMode, expected, backupId, storageLocator },
  fail,
) => {
  if (
    [
      `Backup mode: ${expectedMode}`,
      `Files backed up: ${expected.length}`,
      `Exact includes backed up: ${expectedMode === "exact" ? expected.length : 0}`,
    ].some((count) => !stdout.includes(count))
  ) {
    fail(`stdout counts must derive from the manifest selection`);
  }

  if (
    Object.entries({
      schemaVersion: 1,
      mode: expectedMode,
      storagePolicy: "outside-git-worktree",
      backupId,
      storageLocator,
      fileCount: expected.length,
    }).some(([key, value]) => manifest[key] !== value) ||
    !Array.isArray(manifest.files) ||
    manifest.files.length !== expected.length
  ) {
    fail(`manifest metadata does not reconcile with ${expectedMode} sources`);

    return false;
  }

  const sources = manifest.files.map((entry) => entry.source);

  if (sources.join("\n") !== expected.join("\n")) {
    fail(`${expectedMode} manifest sources differ from the selected source set`);
  }

  if (new Set(sources).size !== sources.length) {
    fail(`manifest source paths must be unique`);
  }

  return true;
};

const checkCopiedFile = (entry, backupDir, destinations, { isWithin, fail }) => {
  if (!isReleaseEvidenceString(entry.destination) || !entry.destination.startsWith("files/")) {
    fail(`manifest destination must be a relative path below files/`);

    return;
  }

  const destination = path.join(backupDir, entry.destination);

  if (!isWithin(backupDir, destination)) {
    fail(`manifest destination escapes the backup root: ${entry.destination}`);

    return;
  }

  if (destinations.has(entry.destination)) {
    fail(`manifest destination collision: ${entry.destination}`);
  }

  destinations.add(entry.destination);

  if (!fs.statSync(destination, { throwIfNoEntry: false })?.isFile()) {
    fail(`manifest destination is not a copied file: ${entry.destination}`);

    return;
  }

  const sourceSize = fs.statSync(entry.source).size;
  const destinationSize = fs.statSync(destination).size;
  const sourceHash = sha256(entry.source);
  const destinationHash = sha256(destination);

  if (
    [
      [entry.size, sourceSize, destinationSize],
      [entry.sha256, sourceHash, destinationHash],
    ].some(([expected, source, copy]) => expected !== source || expected !== copy)
  ) {
    fail(`manifest size/hash does not reconcile for ${entry.source}`);
  }
};

const checkCopiedPayload = (manifest, { backupDir, manifestPath }, isWithin, fail) => {
  const destinations = new Set();

  for (const entry of manifest.files) {
    checkCopiedFile(entry, backupDir, destinations, { isWithin, fail });
  }

  const copiedFiles = filesBelow(backupDir)
    .filter((file) => file !== manifestPath)
    .map((file) => path.relative(backupDir, file).split(path.sep).join("/"))
    .toSorted();

  const manifestedFiles = manifest.files.map((entry) => entry.destination).toSorted();

  if (copiedFiles.join("\n") !== manifestedFiles.join("\n")) {
    fail(`copied payload must reconcile exactly with manifest destinations`);
  }
};

export const createManifestValidator =
  (reportError, isWithin) => (curator, result, expectedMode, expectedSources) => {
    const scriptLabel = path.join(curator.dir, "scripts", curator.backup);
    const fail = (message) => reportError(`${scriptLabel}: ${message}`);
    const locations = readReportedPaths(result, expectedMode, fail);

    if (!locations || !checkManifestPath(locations, isWithin, fail)) {
      return null;
    }

    const manifest = readManifest(locations.manifestPath, fail);

    if (!manifest) {
      return null;
    }

    const expected = [...new Set(expectedSources.map((file) => path.resolve(file)))].toSorted();

    if (
      !checkManifestMetadata(
        manifest,
        result.stdout,
        { ...locations, expectedMode, expected },
        fail,
      )
    ) {
      return null;
    }

    checkCopiedPayload(manifest, locations, isWithin, fail);
    const { backupDir, backupId, backupRoot, storageLocator } = locations;

    return { backupDir, backupId, backupRoot, manifest, storageLocator };
  };
