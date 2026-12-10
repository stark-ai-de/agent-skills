import path from "node:path";
import { writeExclusiveFile } from "./backup-exclusive-file.mjs";

export const toManifestPath = function toManifestPath(value) {
  return value.split(path.sep).join("/");
};

export const publishBackupManifest = function publishBackupManifest(
  { backupId, storageLocatorRoot, mode, plan, manifestName },
  taskOwnedFiles,
  writerChecks,
) {
  const storageLocator = toManifestPath(path.join(storageLocatorRoot, backupId));

  const manifestFiles = plan.map(({ destination, sha256: hash, size, source }) => ({
    destination,
    sha256: hash,
    size,
    source,
  }));

  const manifest = {
    schemaVersion: 1,
    mode,
    storagePolicy: "outside-git-worktree",
    backupId,
    storageLocator,
    fileCount: plan.length,
    files: manifestFiles,
  };

  const manifestContent = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  writeExclusiveFile(
    {
      name: manifestName,
      content: manifestContent,
      expectedHash: writerChecks.sha256(manifestContent),
      label: "backup manifest",
      relativePath: manifestName,
    },
    taskOwnedFiles,
    writerChecks,
  );

  return storageLocator;
};
