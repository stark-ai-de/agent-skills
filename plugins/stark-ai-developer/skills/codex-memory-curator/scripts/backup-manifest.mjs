export const encodeBackupManifest = ({ backupId, mode, plan, storageLocator }) => {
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

  return Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
};
