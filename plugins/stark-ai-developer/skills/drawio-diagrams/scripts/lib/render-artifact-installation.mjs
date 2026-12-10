import {
  fingerprintArtifact,
  verifyBackupArtifact,
  verifyInstalledArtifact,
  verifyStagedArtifact,
} from "./render-transaction-fingerprint.mjs";

const retainRacedBackup = function retainRacedBackup(item, operations, verifyStaging) {
  item.backupRace = true;

  try {
    // Restore the moved inode without clobbering a path another writer recreated.
    // Keep the backup link in staging either way so cleanup cannot discard it.
    verifyStaging();
    operations.linkSync(item.backup, item.destination);
    verifyStaging();
  } catch {
    // A destination collision is safe: both paths remain available for recovery.
  }
};

export const backupRenderDestinations = (state, operations, verifyStaging) => {
  for (const item of state) {
    verifyStaging();

    if (!operations.existsSync(item.destination)) {
      continue;
    }

    item.backupIdentity = fingerprintArtifact(item.destination, operations, "render destination");
    verifyStaging();
    operations.renameSync(item.destination, item.backup);
    item.backedUp = true;

    try {
      verifyStaging();
      verifyBackupArtifact(item, operations);
      verifyStaging();
    } catch (error) {
      retainRacedBackup(item, operations, verifyStaging);
      throw new Error("render destination content could not be verified after backup", {
        cause: error,
      });
    }
  }
};

export const installRenderArtifacts = (state, operations, verifyStaging) => {
  for (const item of state) {
    // Re-check at the installation boundary because destination backup work
    // gives a concurrent exporter time to replace a previously verified path.
    verifyStaging();
    verifyStagedArtifact(item, operations);
    verifyStaging();
    // Staging lives beside the outputs, so hard links provide atomic no-clobber
    // installation without a cross-device fallback that could overwrite a race.
    operations.linkSync(item.staged, item.destination);
    item.installed = true;
    verifyStaging();
    // The source path can still be swapped after the final lstat and before
    // link(2) resolves it. Never report success unless the public link proves
    // it references the exact regular file that was validated.
    verifyInstalledArtifact(item, operations);
    verifyStaging();
  }
};

export const verifyRenderBackups = (state, operations, verifyStaging) => {
  for (const item of state) {
    if (!item.backedUp) {
      continue;
    }

    verifyStaging();
    verifyBackupArtifact(item, operations);
    verifyStaging();
  }
};
